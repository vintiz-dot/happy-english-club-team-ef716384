# A6 - Lesson Intelligence and Voice inventory

Agent A6, Project Aurelia, 29 Nov 2026. Investigation only: read with Read / Grep / Glob and read-only `git log`. Nothing was run, no database, storage or network was touched, no existing file was edited. Every claim below cites the file and line it comes from; "not verified" marks anything the code alone cannot settle (for example which migrations are live).

Registry: `docs/project-aurelia/registry/A6-lesson-intelligence.json` (one record per screen, panel and dialog).

---

## 0. Headline findings

1. **The "duplicate" report page is not a duplicate yet.** `/teacher/lesson-reports` (the lesson-monitor reader, `TeacherLessonReports.tsx`) is the ONLY screen that can play lesson audio, answer voice groups (which teach voiceprints and score every voice model), show the monitor's flags, target words and "unwritten speech" bands, delete a monitor report, record pilot feedback, set target words for coming lessons and stop the pilot. The canonical page `/teacher/lesson-report/:sessionId` shows a read-only cut of the same transcript and none of those actions (section 2).
2. **AGENTS.md is stale on reachability.** It says the pilot reader is "unlinked from the menu". Since commit a924270e (27 Nov) it is a menu tab, "Lesson monitor", shown only to a teacher of a monitor class (`src/lib/navSections.ts:55`, filtered at `:124-133`, fed by `Layout.tsx:67,117` and `CommandPalette.tsx:48,85-87`).
3. **A breadcrumb points to the wrong list.** The parent of `/teacher/lesson-report/:id` is `/teacher/lesson-reports`, the teacher-only pilot reader (`src/lib/breadcrumbs.ts:34`), not the canonical list `/teacher/class-reports`. An admin following it hits a teacher-only route (`App.tsx:187`); a non-pilot teacher lands on "The lesson monitor pilot is not on for any of your classes" (`TeacherLessonReports.tsx:60-63`). The page's own back link goes to `/teacher/attendance` labelled "Lessons" (`TeacherLessonReportReview.tsx:165`).
4. **Some privacy wording on screen no longer matches the pipeline, and must not be copied into a redesign.**
   - "The audio is transcribed on the school laptop, overnight, and never leaves it" (`RecordedInClass.tsx:101`) and "Lesson audio is transcribed on the school laptop and never leaves it" (`TeacherTranscripts.tsx:869`). Root AGENTS.md ("Lesson recorder audio") says the monitor now runs on an Oracle VM with `--remote` and transcribes with Groq `whisper-large-v3` and Cloudflare `whisper-large-v3-turbo`. The pilot consent line in `docs/LESSON_MONITOR_PILOT_RUNBOOK.md:36` says "The recording is not sent to any other company or country."
   - "it is kept only until 3 hours after the report is made" (`TeacherLessonReports.tsx:249`). Migration `20261127140000_recorder_audio_kept_for_voice_groups.sql` (header) keeps the audio until every voice group is answered, or for at most 7 days. Whether that migration is live is not verified here.
   - "While the school laptop writes them overnight" (`src/lib/lessonMonitor.ts:18`) now describes the VM path too.
   These are owner and legal-wording decisions. A redesign must keep the meaning true and must not invent new reassurances.
5. **Data exists that no screen renders.** In the report body: `mics.speaking` (per-child seconds, `unknown_s`, `overlap_s`, per-mic "probably one of", `short_share`), `mics.map_suggestions` (seat corrections), `mics.swaps`, `mics.alignment`, line `src` (which track carried a line). Nothing in `src/` reads them (grep for `children_s|by_mic|map_suggestions|overlap_s|swaps|alignment` finds only `teacher_worn` in `lessonMonitor.ts:78-82`). Admin > Voices does not render the sweep curve, `shown_vs_blind` or `by_week` that its own types carry (`voiceAdmin.ts:24-25,48`).
6. **The per-word timestamps a "karaoke" transcript would need do not reach the browser.** The transcription providers return words with start and end (`scripts/lesson-monitor/providers/__init__.py:12-13`) and the job shifts them (`nightly.py:433`), but the report keeps one line per segment: `t`, `e`, `text`, `u`, `f`, `who` (`scripts/lesson-monitor/report.py:114-121`), plus `g`, `m`, `src` added by the voice step (`multimic.py:303-318`). Groq words carry no probability (`providers/groq.py:4-5`).

---

## 1. Screens, tabs, dialogs, entry points

Route guards are in `src/App.tsx:186-200, 214`. "Staff of the lesson" = `lesson_report_staff_can` (admin, a teacher of the class, a TA on the session; `20261121130000_lesson_reports.sql:53-56`). "May listen" = `recorder_can_listen` (admin, the class's standing teacher, the teacher of that session; `20261112100000_class_recorder.sql:278-289`).

| # | Screen / part | File | Route / host | Guard | What it does | Visible entry points |
|---|---|---|---|---|---|---|
| 1 | Record & transcripts | `src/pages/TeacherLessons.tsx` | `/teacher/recorder` (`?tab=transcripts`, `&class=`, `&lesson=`) | teacher, admin (`App.tsx:194`) | Two tabs, both kept mounted and one hidden so a recording is never interrupted (`TeacherLessons.tsx:52-56`); "Class reports for you" cue on top (`:42`); red dot on the Record tab while active (`:48`) | Menu "Record & transcripts" for teacher and admin (`navSections.ts:76,99`); "Open the recorder" button on the floating bar (`session.ts:836`); "Paste a transcript" link from the lesson report (`LessonRecord.tsx:51,60`); `/teacher/transcripts` redirects here (`App.tsx:200`) |
| 2 | Record tab, teacher view | `src/components/recorder/DailyRecorder.tsx` | inside #1 | as #1 | Today's lesson, "Ready for today", microphone ticks, error board, earlier-recordings panel, resume notice, live level meters, markers, Mic map, Who's speaking, saving / saved states, Stop dialog, Discard dialog (type DISCARD) (`DailyRecorder.tsx:371-560`) | Tab "Record" |
| 3 | Microphones (setup wizard) | `src/components/recorder/SetupWizard.tsx` | view inside #1 | as #1 | Six steps: before you start, choose mics, check levels (meters), 10 s test recording with playback, internet, save; "My microphone is my phone" option (`SetupWizard.tsx:27,218,271-301`) | "Microphones" button in `RecorderHeader` (hidden while a lesson is armed/recording, `TeacherRecorder.tsx:20-28`); "Set up the microphones" notice (`DailyRecorder.tsx:376`) |
| 4 | Recorder admin | `src/components/recorder/RecorderAdminPanel.tsx` | view inside #1 (default for admin, `TeacherRecorder.tsx:18`) | admin by role; every write is an RPC that re-checks | Tabs Classes / Recordings / Who did what (`RecorderAdminPanel.tsx:95-136`): class switch with consent confirmation, missing-consent list, record a child's consent (dialog, `:262,284`), switch-off dialog (`:248`), recordings with verified duration and deletion request, audit log. "No playback in this version" (`:115`) | Admin opens /teacher/recorder; toggle in header |
| 5 | Floating recording bar | `src/components/recorder/session.ts:806-836` | every page, DOM drawn outside React | the recording teacher's tab | "Recording" / saving / alert, Stop, "Open the recorder" | Automatic while armed/recording/saving |
| 6 | Mic map | `src/components/recorder/MicMapBoard.tsx` | inside #2 while capturing (`DailyRecorder.tsx:518`) | teacher of class or admin (`20261128090000_lesson_mic_seats.sql:56-65`) | Tap mic 1-4 per child, confirm or skip; prefilled from last lesson; "moved to mic N" (`MicMapBoard.tsx:15-108`) | Only while capturing |
| 7 | Who's speaking (embedded) | `src/components/speakers/SpeakerTapPanel.tsx` (`embedded`) | inside #2 while capturing (`DailyRecorder.tsx:519-524`) | staff of the lesson (`20261121140000_lesson_speaker_marks.sql:103-110`) | Tap the child speaking, Teacher, chorus, Nobody, Undo, long-press = conversation, "a child moved to another mic" (`SpeakerTapPanel.tsx:136-221`) | Only while capturing |
| 8 | Who's speaking (phone page) | `src/pages/LessonSpeakers.tsx` | `/teacher/speakers`, `/teacher/speakers/:sessionId` | teacher, admin (`App.tsx:192-193`); DB: staff of the lesson | Today's lessons to pick from (`LessonSpeakers.tsx:31-75`), then the full tap board with a fixed bottom bar (`SpeakerTapPanel.tsx:215-221`) | Link "Open Who's speaking" on the recorder while capturing (`DailyRecorder.tsx:501-505`). **No menu entry**; not in `navSections.ts` |
| 9 | Phone microphone | `src/pages/TeacherPhoneMic.tsx` | `/teacher/recorder/phone` | teacher, admin (`App.tsx:195`) | The phone records the teacher track into the laptop's recording; laptop link status; wake lock; dimmed view; full-screen red "YOUR MICROPHONE STOPPED" overlay; gap list; Stop both (`TeacherPhoneMic.tsx:338-428`) | **No link**: only typed from text instructions (`PhoneLinkStatus.tsx:15`, `SetupWizard.tsx:218` which still says "press Join" while the button says "Record", `TeacherPhoneMic.tsx:380`) |
| 10 | Lark import | `src/components/recorder/LarkImport.tsx` | inside #12 | DB: may record that lesson, class still on, consent (`20261128120000_recorder_lark_tracks.sql` header) | Pick each transmitter's WAV files, encode 16 kHz FLAC in a Worker, upload, confirm, "may wipe" (`LarkImport.tsx:15-22,249-287`) | "Add Lark mics" on a complete recording whose audio is not deleted (`RecordedInClass.tsx:119-121`) |
| 11 | Transcripts & analysis tab | `src/pages/TeacherTranscripts.tsx` (`embedded`) | inside #1, `?tab=transcripts` | as #1; DB: class-held teacher or admin | Class + lesson picker, upload .txt/.vtt/.srt or paste, Analyze (text only to `analyze-transcript`), lesson list, insights, approval panel, legacy hold, resources (`TeacherTranscripts.tsx:785-905` and below). The Whisper audio upload is hidden when embedded (`:837-850`) | Tab "Transcripts & analysis" |
| 12 | Recorded in class | `src/components/lessons/RecordedInClass.tsx` | top of #11 (`TeacherLessons.tsx:54`) | reads as the caller | Last 3 weeks of recordings with their state (section 3.8), minutes recorded, "Paste a transcript", "Add Lark mics" (`RecordedInClass.tsx:96-135`) | Shown when at least one readable recording exists |
| 13 | Class reports for you (cue) | `src/components/lessons/LessonReportCue.tsx`, `src/hooks/useLessonReportCue.ts` | top of #1 | only rows the caller can read (lesson_monitor_reports = lesson's teacher) | Lists monitor lessons whose draft is building / ready / failed; **builds the draft itself** once per lesson per browser by calling `lesson-report-draft` (`useLessonReportCue.ts:47-52`) | Automatic |
| 14 | Lesson reports (list) | `src/pages/TeacherClassReports.tsx` | `/teacher/class-reports` | teacher, admin (`App.tsx:188`) | Caller's lessons of the last 21 days (admin: all), state badge (approved / ready / building / failed / none), "Download reports" zip for approved (`TeacherClassReports.tsx:21-121`) | Menu "Lesson reports" for teacher (`navSections.ts:53`) and admin (`:96`) |
| 15 | **Lesson report (canonical)** | `src/pages/TeacherLessonReportReview.tsx` | `/teacher/lesson-report/:sessionId`; `/class-report/:sessionId` redirects here (`App.tsx:72,190`) | teacher, admin (`App.tsx:189`); edit only when `useLessonReportTeacherCan` (`:97,124`); a TA reads and adds photos | Plan picker, photos, build / rebuild draft, edit every section, gaps (staff), name suggestions (staff), end-of-lesson speaking grades (staff), parents, photos to share, quiz editor, approve, download all PDFs, "What was recorded" (`:162-437`) | #14 list; cue #13; notification bell (`NotificationBell.tsx:122`); attendance drawer (`AttendanceDrawer.tsx:316,537`); session drawer on Schedule (`SessionDetailDrawer.tsx:268`) |
| 16 | What was recorded | `src/components/lessonReports/LessonRecord.tsx` | bottom of #15 (`TeacherLessonReportReview.tsx:431-436`) | reads as the caller; each source optional | Share of talk time (monitor range, or words share, or taps), each child row, transcript (monitor / spoken / text), "Paste a transcript", "Match transcripts", admin-only source list (`LessonRecord.tsx:55-161`) | Always on #15 |
| 17 | Match transcripts | `src/pages/TranscriptMatching.tsx` | `/transcript-matching` | teacher, admin (`App.tsx:191`) | Needs a decision / Decided / Matched automatically; pick lesson, "None of these", Undo; twin-audio warning (`TranscriptMatching.tsx:25-127`) | Only the "Match transcripts" button on #16 (`LessonRecord.tsx:61`). Back link says "Schedule" (`:93`) |
| 18 | **Lesson monitor (pilot reader)** | `src/pages/TeacherLessonReports.tsx` | `/teacher/lesson-reports` | **teacher only** (`App.tsx:187`); DB: the lesson's own teacher (`20261117090000:910-913`) | Report list, report detail with summary, flags, talk range and strip, target words, voice groups, feedback, transcript with play buttons, delete; target words for coming lessons; stop the pilot (`TeacherLessonReports.tsx:28-380`) | Menu tab "Lesson monitor" in "Class notes & reports", pilot teachers only (`navSections.ts:55`); command palette; breadcrumb parent of #15 (`breadcrumbs.ts:34`) |
| 19 | Voices in this lesson | `src/components/lessonMonitor/VoiceGroups.tsx` | inside #18 (`TeacherLessonReports.tsx:166-169`) | the report's teacher (`20261124120000:334-340`) | Name each voice group: "Yes, <child>", seated children at that mic, another child, Several voices, Me, Don't know, Change (`VoiceGroups.tsx:54-131`) | Only inside #18 |
| 20 | Class Reports (family / child) | `src/pages/StudentLessonReports.tsx` + `src/components/student/LessonReports` | `/student/lesson-reports` | no route guard; DB `get_lesson_reports_for_student` asks `can_view_student` (`StudentLessonReports.tsx:11-16`) | Approved class part + that child's part only | Student nav (`StudentNavBar.tsx:40`), family dashboard (`FamilyDashboard.tsx:423-428`), student lessons (`StudentLessons.tsx:98`) |
| 21 | Admin > Voices | `src/components/admin/tabs/VoicesTab.tsx` | `/admin?tab=voices` (`Admin.tsx:69-70`) | admin route; RPC admin-only | Stale-snapshot warning, four tiles, "Where it stands" steps, accuracy by model, children (consent + seconds), Four Lark mics health, by class (`VoicesTab.tsx:125-322`) | Admin menu System > "Voices" (`navSections.ts:119`) |
| 22 | Voice points (classroom tool) | `src/components/classroom-tools/VoiceAwardTool.tsx`, `src/components/voiceAward/*` | Classroom tools launcher (`ClassroomToolsLauncher.tsx:85`); overlay app-wide (`App.tsx:131,242`) | staff | Teacher voiceprint + wake word enrolment (`VoiceEnrolDialog.tsx` header), status pill, award card, board overlay | Classroom tools "Voice points" |
| 23 | Audit clips (evaluation) | `src/components/admin/tabs/AuditClipsTab.tsx` | `/admin?tab=audit-clips` | admin | Evaluation clips in the private `audit-clips` bucket. Out of A6 scope beyond noting it is voice data | Admin menu System > "Audit clips" (`navSections.ts:118`) |
| - | Legacy `TeacherRecorder` default export | `src/pages/TeacherRecorder.tsx:43-50` | none | - | "Kept for any old import"; no route uses it | **NO VISIBLE ENTRY** (legacy) |
| - | Non-embedded Transcript Insights with Whisper audio upload | `TeacherTranscripts.tsx:837-850,875-878` | none since `/teacher/transcripts` redirects | - | The online audio upload; backend `transcribe-lesson-audio` kept | **NO VISIBLE ENTRY** (deliberate, `docs/LESSON_CAPTURE_MERGE_PLAN.md` s.3) |

---

## 2. The duplicate-report question

### 2.1 Feature by feature

| Capability | Pilot reader `/teacher/lesson-reports` | Canonical `/teacher/lesson-report/:sessionId` |
|---|---|---|
| Route guard | `teacher` only (`App.tsx:187`) | `teacher`, `admin` (`App.tsx:189`) |
| Unit | One `lesson_monitor_reports` row (per recording) | One session |
| Report list | Own reports, newest first, "New" badge, minutes noted (`TeacherLessonReports.tsx:78-98`) | List lives on `/teacher/class-reports` (21 days, state badge) |
| Fixed uncertainty notes | `view.notes` (`:136-138`), wording in `lessonMonitor.ts:17-32` | Transcript note only: "Words may be wrong or missing" (`LessonRecord.tsx:123`) |
| Flags with jump-to-time | Yes (`:139-148`) | No |
| Talk time | Range + 10 s strip, only when `mics.teacher_worn` (`:149-155`, `lessonMonitor.ts:81-83,130`) | Range only, no strip (`LessonRecord.tsx:66-70`); or word share from a pasted labelled transcript; or tap share |
| Target words heard / not, with times, mic split | Yes (`:221-238`) | No |
| Structures counts | Yes (`:234`) | No |
| Unwritten-speech bands | Yes (`:157-159,183-186`) | No |
| Transcript lines | All, collapsible, grey/faded, T chip, speaker chip per line (named / tapped / suggested / several) (`:173-214`) | First 300 then "Show the whole transcript"; T marker, faded/uncertain; no speaker chips (`LessonRecord.tsx:125-153`) |
| Audio playback | Click a time to play that moment: downloads ONE room chunk through `files.download`, seeks inside it (`:252-276`, `useLessonMonitor.ts:61-99`); says when audio is gone (`:126-130,249`) | None |
| Voice groups (teaches voiceprints, scores models) | Yes, the only UI (`:166-169`, `VoiceGroups.tsx`) | No |
| Pilot feedback (minutes, used?) | Yes (`:287-311`, RPC `lesson_monitor_report_feedback`) | No |
| Opening marks `first_opened_at` | Yes, on open (`useLessonMonitor.ts:54`) | No |
| Delete the report now | Yes (`:313-330`, `lesson_monitor_delete_report`) | No |
| Target words for coming lessons | Yes, next 7 days (`:332-360`, `lesson_monitor_set_targets`) | No |
| Stop the pilot (kill switch) | Yes (`:362-380`, `useLessonMonitor.ts:196-205`) | No |
| AI draft, edit, approve, families, quiz, photos, plan, PDFs | No | Yes (`TeacherLessonReportReview.tsx:162-437`) |
| Each child (attendance, points, word share, tapped seconds, notes) | No | Yes, staff only (`LessonRecord.tsx:99-120`) |
| Pasted / older transcripts | No | Yes, with read-time matching (`useSessionClassReport.ts:70-86`) |
| Data sources | `lesson_monitor_reports` (body), `lesson_monitor_voice_groups`, `class_recording_chunks` (room), `class_recordings.status`, `lesson_speaker_roster`, `lesson_monitor_my_classes`, `lesson_monitor_my_lessons` (`useLessonMonitor.ts`) | `sessions`, `lesson_reports`, `lesson_report_students`, `lesson_report_drafts`, `session_lesson_plans`, `lesson_monitor_reports.body`, `lesson_speaker_marks`, `enrollments`, `attendance`, `point_transactions`, `class_transcripts` (`useSessionClassReport.ts:56-72`), plus `useLessonReport` hooks |
| What an admin sees | Cannot open (route) and RLS would return nothing (`20261117090000:30-34,910-913`) | Opens, edits, approves; the monitor transcript part is empty because `lesson_monitor_reports` is unreadable to an admin who is not the lesson's teacher (`useSessionClassReport.ts:60`); the source line says "lesson monitor no" (`LessonRecord.tsx:157-161`) |

### 2.2 Unique capability still in the pilot reader

Playback, voice-group naming, flags, target-word evidence, unwritten bands, per-line speaker chips, report deletion, pilot feedback, coming-lesson target words, the teacher's kill switch. Voice-group naming matters most: teachers' answers are the only thing that teaches voiceprints and the only ground truth for Admin > Voices (`docs/LESSON_MONITOR_PILOT_RUNBOOK.md:233-241`; root AGENTS.md "the teacher's answers stay the ONLY thing that teaches voiceprints").

### 2.3 Reachable from visible UI?

Yes for a teacher of a monitor class: menu tab "Lesson monitor" (`navSections.ts:55`), the command palette, and (by accident) the breadcrumb of the canonical page. `lesson_monitor_my_classes` returns a class when the caller is its standing teacher OR already owns a report in it (`20261117090000:708-717`), so a teacher keeps the tab after the pilot ends. Not reachable for admins, TAs or non-monitor teachers.

### 2.4 Recommendation: fold in, keep the permission boundary exactly

Fold the pilot reader into the canonical lesson page as a teacher-only "Recording" area, then turn `/teacher/lesson-reports` into a redirect. Conditions:

1. **Do not widen RLS and do not move the route guard.** The canonical route admits admins. Every monitor panel must render from a `lesson_monitor_reports` read made as the caller; for anyone the database refuses (admins, TAs, a cover teacher), the panel shows one honest line ("Only the lesson's own teacher can open the lesson monitor's transcript and voices") and nothing else. Never infer from an empty read that "nothing was recorded" for an admin: `RecordedInClass` can say a recording exists while the report is unreadable.
2. **Session key.** `lesson_monitor_reports.session_id` is nullable and `ON DELETE SET NULL` (`20261117090000:119`). A report without a session cannot be reached from a session page, so keep a small "Monitor reports without a lesson" list (the current list) until the owner confirms none exist.
3. **Class-level controls are not lesson-level.** "Target words for coming lessons" and "Stop the pilot" belong on the lesson list page (`/teacher/class-reports`) in a "Lesson monitor" strip shown only when `lesson_monitor_my_classes` returns rows, not inside one lesson.
4. **Keep the pilot feedback and `first_opened_at` behaviour** while the pilot's stop rules run (`docs/LESSON_MONITOR_PILOT_RUNBOOK.md:164-174`): the owner's status report reads them.
5. **Fix the breadcrumb** (`breadcrumbs.ts:34` to `/teacher/class-reports`) in the same change; it is tested by `scripts/pgtest/breadcrumbs.test.mjs`.
6. **Copy the uncertainty wording verbatim** from `WORDING` / `VOICE_WORDING` (`lessonMonitor.ts:17-32`, `lessonMonitorVoices.ts:34-46`); those strings are the design's and are covered by tests. Fix the three inaccurate sentences in finding 4 only on the owner's word.

If the fold-in is deferred, the minimum is: keep the tab, fix the breadcrumb, and add a "Open the lesson monitor's report" link from the canonical page's Recording section for the lesson's teacher (the report id is readable to that teacher only, so the link appears only for them).

---

## 3. What data really exists for a "lesson workspace"

RLS key: T = the lesson's own teacher (`teacher_user_id`), L = may listen (admin, standing teacher, session teacher), S = staff of the lesson (adds TA), A = admin, F = family / child.

| # | Data | Where | Shape | Who reads |
|---|---|---|---|---|
| 3.1 | **Audio** | bucket `class-recorder-audio`, R2 since 27 Nov via `files.download` (`useLessonMonitor.ts:91-99`); rows `class_recording_chunks` (`storage_path, t_start_ms, t_end_ms, track`) | FLAC 16 kHz mono chunks per track `teacher`, `room`, `mic1..mic4`; Lark chunks up to 4 min and on the transmitter's own clock (`20261128120000` header) | L (`20261112100000:2036-2038, 2210-2212`). Never F. Playable in the browser today, one chunk at a time (`TeacherLessonReports.tsx:259-274`) |
| 3.2 | **Audio lifetime** | `recorder_transcribed_audio_deletable` | due 3 h after report + `report_made` run (`20261125120000` header); kept while voice groups are unanswered, at most 7 days (`20261127140000` header, live status not verified); 30-day hard limit (`recorder_settings.retention_days`, `20261112100000:135`); hourly deletion | `class_recordings.status = 'deleted'` / `audio_deleted_at` readable by L |
| 3.3 | **Transcript lines (monitor)** | `lesson_monitor_reports.body.lines[]` | `{t, e, text, u (unsure, bool), f (faded = no matching sound), who: "T"|null, g: "G<n>" voice group, m: tapped child id, src: track}` (`report.py:114-121`, `multimic.py:303-318`, `lessonMonitorVoices.ts:4-8`). Segment-level only, seconds from lesson start; `lesson.offset_s` maps to the recording (`report.py:194`) | T only (30 days) |
| 3.4 | Per-word timestamps | VM memory only | `{w, start, end, p}` (`providers/__init__.py:12-13`); p is None for Groq | Nobody in the app: **not stored** |
| 3.5 | **Speaker labels** | line `who`/`m`/`g`; `lesson_monitor_voice_groups` | kinds rendered by `speakerOf` (`lessonMonitorVoices.ts:86-94`): `named` (teacher's answer), `teacher` (answer "teacher" or lapel), `tapped` (Who's-speaking tap), `several`, `suggested` (computer's guess shown as "Name?"), none. Per-mic "probably one of" exists only in `mics.speaking.by_mic` with `not_a_name: true` (`attribute.py:304`) and is not rendered | T |
| 3.6 | Confidence | `u` per line (bool); `suggested_score` real -1..1 per group (`20261124120000:63`) | No per-word or calibrated probability. About 1 group in 5 (Lark, `attribute.py:54`) or 4 (`voice.py:49`) has its guess withheld on purpose (blind) | T (score is read by `useVoiceGroups` but never shown, `useLessonMonitor.ts:159`) |
| 3.7 | Teacher-confirmed vs model-suggested | `lesson_monitor_voice_groups.answer` (`child|several|teacher|unknown`), `student_id`, `answered_by/at`, `learned_at` vs `suggested_student` | Constraint `answer='child' <=> student_id` (`20261124120000:70`) | T reads and answers (`lesson_monitor_name_voice_group`); A only via aggregates |
| 3.8 | Overlap | `mics.speaking.overlap_s` (seconds of child speech over the teacher) | one number per lesson | T, not rendered |
| 3.9 | **Talk time** | `body.talk_time` `{teacher_pct:[lo,hi], others_pct:[lo,hi], timeline: "TO-..." 10 s steps, step_s}`; shown only with `mics.teacher_worn` (`lessonMonitor.ts:81-83,130`); `mics.speaking` `{teacher_s, children_s{id:s}, unknown_s, overlap_s, named_s, by_mic{mic:{seconds, probably[], not_a_name}}, short_s, short_share}` (`attribute.py:301-306`); taps `lesson_speaker_marks` -> `markShare` (90 s cap, `sessionClassReport.ts:275-297`); word share from labelled pasted transcripts (`sessionClassReport.ts:109-126`) | body: T. Taps: S. Pasted transcripts: class staff. **Per-child seconds are teacher/admin only and must not reach families** (root AGENTS.md, Lark section) |
| 3.10 | **`mics` part** | `body.mics` `{teacher_worn, engine, tracks, alignment{reference, tracks{mic: fit summary}}, speaking, map_suggestions[{suggested, mic, seconds, share, board_mic, from_s}], enrol{turns, groups, refused}, swaps{by_voice, by_device, unnamed_segments}, settings{segments, vad, bleed_db, timing_s, duplication, short_s}}` (`multimic.py:461-467`); needs `20261128180000` | T only; nothing renders it beyond `teacher_worn` |
| 3.11 | Flags, coverage, targets, patterns | `body.flags[{kind, text, t, e}]`, `body.coverage`, `body.targets{source, words[{word, heard, times, teacher_mic, room}], structures}`, `body.patterns` (`report.py:136-203`) | | T |
| 3.12 | **Processing states** | `recordedLessonState` keys `recording, uploading, failed, queued, retry, refused, ready, gone` (`recordedLessonState.ts:22,37-63`), from `class_recordings.status` (`armed` excluded, `recording`, `uploading`, `complete`, `abandoned`, `deleted`), `audio_deleted_at`, a report row, `lesson_monitor_runs.outcome` (`report_made|refused|failed`, `20261117090000:149`) | Runs are **admin only** (`:919-921`), so for a teacher a refused lesson reads "queued" (`recordedLessonState.ts:6-8`). Draft states `building|ready|failed` (`20261121130000:153`), approved = `lesson_reports` row. Lark `import_state` `importing|complete` and `recorder_mic_import_in_progress(recording)` (`20261128120000` header). No row says "the VM is working on this right now" except `lesson_monitor_audit` `audio_download` (admin read) | L / S / A as listed |
| 3.13 | Run health | `lesson_monitor_runs` (`audio_seconds`, `processing_seconds`, reason codes); Admin snapshot `stats.health` `{engine, last_run, lessons[{date, tracks, residual_ms{mic}, rejected{mic}, processing_s}], precision{basis, model, chosen, buckets, best}}` (`voiceAdmin.ts:27-33`, `20261128190000` header) | | A |
| 3.14 | Live capture health | engine events `level` (~10/s, `src/lib/recorder/index.ts:29`, `controller.ts:1439`), `health` (unplugged, lost, restored, mic_silent recovered, capture_resumed), `error` codes, `upload` progress, `chunk` (`DailyRecorder.tsx:147-185`) | in the browser that records only | the recording teacher |
| 3.15 | Markers | `class_recording_markers` (roll-call start/end, activity, student_name) | | L |
| 3.16 | Mic seats | `lesson_mic_seats` (student, mic, at) | | class teacher, admin |
| 3.17 | AI lesson draft / approved report | `lesson_report_drafts.body` (schema in `docs/LESSON_REPORTS.md:45-66`; gaps, name_moments, speaking grades staff-only), `lesson_reports.class_part / staff_part`, `lesson_report_students.part` | | S; F only through `get_lesson_reports_for_student` (class part + own child's part) |

---

## 4. Honestly buildable over existing data, and what needs a backend

| Feature | Verdict | Why, and limits |
|---|---|---|
| Real waveform | **Not over stored data.** Client-side only, by downloading every room chunk while the audio still exists (3.1-3.2) and decoding it in the browser; no stored peaks. A precomputed peaks file or per-second levels in the body = new VM output + a `lesson_monitor_save_report` shape change | The VM computes per-second dB (`report.py:100-105`) and throws it away. A coarse 10 s speech/silence strip IS buildable from `talk_time.timeline`, only when `teacher_worn` |
| Synchronized playhead + transcript click-to-seek | **Buildable for the lesson's teacher while audio exists.** Seek already works chunk by chunk (`TeacherLessonReports.tsx:259-274`); a continuous player can queue consecutive room chunks and highlight the line whose `[t,e]` holds `currentTime - offset_s` | Line-level only (no word highlighting, 3.4). After deletion: text only, as now. Admin: no (RLS on the body) |
| Speaker-segment timeline | **Line-level: buildable** from `lines[].t/e/who/g/m/src` + group answers, for T. **Segment-level with scores: not** (Lark segments `{a, e, named, score, mics}` are kept on the VM, `multimic.py:468`) | Must show "suggested" and "probably one of" differently from "named" |
| Confidence indicators | **Partial.** Line unsure/faded (bool) exists and is shown. Group `suggested_score` exists | Do **not** show the raw score as a percentage or bar: it is a cosine, not a probability, and showing it next to blind groups would undo the blind design (`docs/LESSON_MONITOR_PILOT_RUNBOOK.md:237`). Calibrated per-line confidence = backend |
| Participation by child | **Buildable, staff-only**, from `mics.speaking.children_s` (T), `markShare.perStudentS` (S), word share (staff). `by_mic` must read "probably one of", never a name | Never on any family / child surface, PDF or the family progress report until Admin > Voices shows targets met (root AGENTS.md). Admin cannot see the monitor's per-child seconds today (body is T-only); only tap and word shares |
| Processing lifecycle | **Buildable** by composing `recordedLessonState` + draft status + `lesson_reports` + Lark `import_state` | For teachers "refused" stays "queued" unless the owner adds a teacher-readable reason. "Being transcribed now" needs a new status row (backend) |
| Recording-time mic level meter | **Exists** (`pieces.tsx:55-80`, `DailyRecorder.tsx:488-495`; phone `TeacherPhoneMic.tsx:390-392`). Lark transmitters have none (they record internally) | Restyle only; keep the word ("Good", "Too loud - clipping"), which is the status; the bar is decoration (`pieces.tsx:55`) |
| Channel health | **Buildable.** During capture: engine health/error events. After: `flags` (`room_missing`, `teacher_missing`, `teacher_mic_loud`, `recorder_gap`), `coverage`, `mics.alignment` / `swaps` (T); Lark residual ms and rejections per lesson (A, snapshot) | No per-chunk health is stored beyond chunk rows (`confirmed_at`, `late`) |

---

## 5. Voice administration today

**What Admin > Voices shows** (`VoicesTab.tsx`, data `lesson_monitor_voice_overview()` admin-only, `20261126090000` header):
- Stale warning when the VM/laptop snapshot is older than 36 h or missing (`:170-180`, `voiceAdmin.ts:55,176-180`).
- Tiles: children with voiceprint consent (and withdrawn), children "known by voice" (>= 20 s on file), voice groups made / reports with voices, groups answered / learned (`:182-187`).
- "Where it stands": six ordered steps (`voiceAdmin.ts:185-196`).
- Accuracy by model: answers, right %, wrong %, not sure %, threshold, verdict (usable / names the wrong child too often / too few / none), a safer threshold from the sweep, shown-to-teachers badge, "ready to choose" after 150 answers, shown-guess agreement (`:206-263`).
- Children: consent state, seconds of voice with a progress bar to 60 s (`:265-290`).
- Four Lark mics health: engine, last run, shown model's precision and coverage at its threshold against the 98 % target, by utterance-length bucket, blind or all basis; per lesson the mic residuals (ms) or rejection codes and processing minutes (`:58-123`).
- By class: groups, answered, shown guess right, last lesson (`:294-316`).
- Not rendered though present in the data: the full threshold sweep per model, `shown_vs_blind`, `by_week`, settings (thresholds, margin, group_min_s), enrolment `samples` (`voiceAdmin.ts:20-48`).
- Enrolment and consent are **read-only** here. Voiceprint consent is recorded by `voice_admin.py consent-all / consent` on the VM/laptop (`LESSON_MONITOR_PILOT_RUNBOOK.md:216-221`); the only enrolment UI is the teacher's "Who's speaking" taps and voice cards, which teach nothing until a teacher answers the group (`OWNER_LARK_CHECKLIST.md:49-60`).

**Model families really in the repo**
- VM / laptop (lesson monitor): ECAPA (`speechbrain/spkrec-ecapa-voxceleb`), TitaNet large (NeMo, ONNX via sherpa), WeSpeaker ResNet34-LM, WeSpeaker CAM++, 3D-Speaker CAM++, 3D-Speaker ERes2NetV2 (`scripts/lesson-monitor/embedders.py:29-42`). Shown model: `ecapa` (`voice.py:46`). Groups are made once with ECAPA so models are judged on the same groups (`LESSON_MONITOR_PILOT_RUNBOOK.md:235`).
- Browser (voice points): WeSpeaker ResNet34 ONNX fetched from Hugging Face into Cache Storage (`src/lib/voiceAward/listenerApi.ts:20-24`, `listener/embedClient.ts:15`), wake word MFCC + DTW; profile in IndexedDB (`listener/profileStore.ts:12-13`).
- Transcription (not speaker models): Groq whisper-large-v3, Cloudflare whisper-large-v3-turbo, local faster-whisper fallback (`scripts/lesson-monitor/providers/`).

**Where evaluation numbers come from.** Every model's guess for every group is computed on the VM/laptop and kept sealed there (`voiceprints.py:246` pending file); when a teacher answers, `voice_admin.py accuracy` scores each model against the answer (blind answers preferred when 30+, `voiceAdmin.ts:32`); `voice_admin.py publish` sends counts, rates, thresholds and per-child seconds as a snapshot to `lesson_monitor_voice_stats` (admin read, last 60 kept, unknown keys refused; `20261126090000` header). Lark precision by duration bucket is `stats.health.precision` (`20261128190000`).

**What a "model comparison" can honestly show today:** per model at its own threshold: n answered, named-right / named-wrong / not-sure shares, verdict; a precision-vs-coverage curve from `sweep` (threshold, named, wrong); for the Lark engine, precision and coverage by utterance length on blind answers. With the caveats always visible: n (the 150-answer rule), the basis (blind or all), that groups were made with ECAPA, and the snapshot's age. It cannot show per-child accuracy for non-shown models, confusion matrices, or anything per lesson beyond the health rows, without a new snapshot key (and the publish function refuses unknown keys).

**Must never leave the device / VM:** voiceprints (`<child>.vp`, `<child>.<model>.vp`, sealed), embeddings (the DB refuses `vec, vecs, embedding, alt, guesses, blind, models` in the body: `20261127110000` and `20261128180000` headers), the hidden per-model guesses and which groups were blind, enrolment / voice-card audio, raw audio copies (tmpfs on the VM), Lark per-segment results, and in the browser the teacher's voice-points voiceprint and wake-word samples (`VoiceEnrolDialog.tsx` header). A redesign must not add an upload, export, "download my voiceprint" or a per-model guess column on any teacher screen.

---

## 6. Consent and privacy controls

| Control | Where | UI | Must not be weakened |
|---|---|---|---|
| Recorder class switch + consent confirmation (wording version) | `class_recording_settings`, `recorder_set_class_recording` | Recorder admin, Classes tab (`RecorderAdminPanel.tsx:102-112,142-262`) | Off by default; a wording change switches every class off (`:103-105`) |
| Recorder child consent | `recorder_child_consents` (admin read, `20261112100000:1976-1978`), `recorder_record_child_consent` | Consent dialog (`RecorderAdminPanel.tsx:262,284`) | Server decides; page only shows gaps |
| Monitor class switch | `lesson_monitor_classes` (on needs teacher, wording, note, every child consented, end date <= 42 days, `20261117090000:106-111`) | On: CLI only (`pilot_admin.py switch-on`). Off: teacher's "Stop the pilot" (`TeacherLessonReports.tsx:362-380`) | Keep a one-tap kill switch for the teacher; never add a switch-on button that skips `lesson_monitor_set_class` |
| Monitor child consent | `lesson_monitor_child_consents` (admin read) | CLI only | A missing row counts as no (`20261117090000:38-44`); withdrawal deletes the class's reports |
| Voiceprint consent | `lesson_monitor_voiceprint_consents` (admin read, `20261124120000:330-332`) | CLI; Admin > Voices read-only | Separate from monitor consent; withdrawal clears suggestions and the VM deletes the voiceprint |
| Continue check | `lesson_monitor_may_continue` returns ok / gone / class_off / consent_missing (`20261117090000:558-569`) | none (job) | Asked before every upload (root AGENTS.md) |
| Report reader rule | `lesson_monitor_can_read_report` = lesson's teacher, still allowed to listen, 30 days (`20261117090000:321-328`) | - | No admin, TA, family or student policy on reports, voice groups or audio |
| Lark import | re-checks switch, consent, who, length (`20261128120000` header) | `LarkImport.tsx` | - |
| Family surfaces | `get_lesson_reports_for_student` (class part + own child), `lesson-report-file` | `StudentLessonReports.tsx` | Nothing from the monitor, voice groups, taps, per-child seconds, gaps, name moments or speaking grades |
| Voice points | voiceprint in IndexedDB, nothing leaves before wake word and voiceprint pass | `VoiceEnrolDialog.tsx`, credit line | Keep the CC BY credit visible |

---

## 7. States, Ivory coverage, phone behaviour

Ivory's attribute is on every route (`src/lib/ivoryScope.ts:23,166`), so "coverage" below is how much of each file uses Ivory tokens (`hec-*`) versus raw Tailwind palette classes or only the shadcn bridge names (counts from a grep of each file).

| Screen | Loading | Empty | Error | Processing | Ivory | Notes |
|---|---|---|---|---|---|---|
| Record & transcripts shell | n/a | n/a | n/a | red dot (`TeacherLessons.tsx:48`) | partial (shadcn bridge only) | Transcripts tab stays mounted while recording |
| DailyRecorder | yes (`:259-261`) | "No more lessons" (`:384-396`) | error board (`:272-292`) | armed / starting / recording / saving / saved / abandoned (`:470-540`) | partial (hec + bridge) | see phone notes |
| SetupWizard | "Opening the microphones" (`:276`) | - | probe errors | test recording countdown (`:292`) | partial | |
| Recorder admin | yes per tab | "No recordings yet", "Nothing has happened yet" | server words shown | - | partial (hec) | |
| Recorded in class | **none** (renders nothing) | **renders nothing** (`RecordedInClass.tsx:92`) | **swallowed** (`:92`) | 8 states | partial, raw `emerald-700 / sky-700 / rose-700` (`:30-33`) | polls every 60 s (`:41`) |
| Class reports cue | none | renders nothing | none | "Being written" spinner | partial (bridge) | auto-calls the paid draft function (`useLessonReportCue.ts:47-52`) |
| Transcript Insights | spinners | "No transcripts yet" (`TeacherTranscripts.tsx:917-919`) | toasts with unwrapped function errors (`:53-63`) | upload / transcribe / analyse progress (`:853-865`) | full (258 hec) | uses framer-motion (`:30`) |
| Lesson reports list | yes (`TeacherClassReports.tsx:96`) | yes (`:98-100`) | yes, raw `rose-700` (`:97`) | state badges | partial, raw amber/emerald/sky/rose badges (`:63-69`) | |
| Lesson report (canonical) | header "Loading..." (`:172`) | "No draft yet" (`:214-217`) | "not switched on", draft failed (`:208-213,220-222`) | "being written" (`:210-211`) | partial, one raw `amber-700` (`:357`) | |
| What was recorded | yes (`LessonRecord.tsx:55`) | "Nothing recorded for this lesson" per part (`:19`) | yes (`:56`) | - | full-ish (hec) | for an admin the monitor part is always empty (RLS) |
| Match transcripts | yes (`TranscriptMatching.tsx:100`) | "Nothing left to match" (`:106`) | yes (`:101`) | Match spinner | full | |
| Pilot reader | yes (`TeacherLessonReports.tsx:54-55`) | pilot off / no reports (`:60-63,79-81`) | "not switched on yet" (`:56-59`); audio gone / play errors (`:126-131`) | - | **full** (149 hec) | |
| Voice groups | - | "all named" | toast on save error (`VoiceGroups.tsx:38`) | saving spinner | full | |
| Who's speaking page | text (`LessonSpeakers.tsx:63`) | "No lesson of yours today" (`:64`); "No child is marked present" | migration-missing text (`SpeakerTapPanel.tsx:127-130`), toast on insert | recording pill | partial (bridge, 2 hec) | |
| Phone microphone | - | - | mic denied text, red overlay | phase text, sent pieces | **none / partial**: raw `bg-red-700 text-white`, `bg-black text-neutral-600` (`TeacherPhoneMic.tsx:342,353`), bridge elsewhere | |
| Lark import | per-file progress | - | refused / paused in raw rose / amber (`LarkImport.tsx:249-287`) | working n of m | partial | |
| Admin > Voices | yes (`VoicesTab.tsx:129-131`) | per card (`:215-216,273-274`) | migration hint + retry (`:132-146`) | refresh spinner | full | |
| Family Class Reports | in child component | - | - | - | full | |

**Phone and capture behaviour (things a redesign must not break)**
- The recorder engine lives at module level above the router (`session.ts` header; `DailyRecorder.tsx:122-131`), capture is in an AudioWorklet and encoding in a Worker, so React re-renders do not stop audio. But while capturing `DailyRecorder` re-renders its whole subtree about 10 times a second (`setLevels` on every level event, `:155`) plus once a second (`:55`), and that subtree includes `SpeakerTapPanel` and `MicMapBoard` (`:518-524`). Uploads share the main thread. Keep any new motion off this screen, isolate the meter into its own subscriber if restyling, and do not add heavy charts or framer-motion to the Record tab. The hidden Transcripts tab (framer-motion, queries) stays mounted during recording (`TeacherLessons.tsx:53`).
- "Microphones" is hidden while a lesson is armed or recording (`TeacherRecorder.tsx:20-22`). Keep that: the wizard opens the same devices.
- Signing out is refused while recording (`signOutGuard.ts`, runbook). A redesign of the shell or menu must keep that guard and the floating bar (`session.ts:806-836`), which is drawn with raw DOM classes and must stay visible in full screen.
- **Phone page:** leaving the page releases the microphone (`TeacherPhoneMic.tsx:310`), and the page sits inside the full `Layout` with the menu (`:339`). Any added link, tab or navigation on that page can end the teacher track mid-lesson. The level state updates on every audio batch (`:177`), a 1 s health check and a 250 ms pull run while open (`:305-306`). Keep the wake lock, the dimmed view and the full-screen red overlay (it must stay above everything, `z-[70]`).
- Voice points opens its own `getUserMedia` (`src/lib/voiceAward/listener/capture.ts:39-40`) with no check of the recorder; whether both together behave on the classroom laptop is not verified.

---

## 8. Proposed design

### 8a. One canonical lesson workspace: `/teacher/lesson-report/:sessionId`

Same route, same guard. Panels in order; every element names its existing source. "T-gated" = rendered only when the caller's own read of `lesson_monitor_reports` returns the row.

1. **Header**: class, date, time (`sessions` via `useLessonInfo`); lifecycle chip (8.1 below); approved badge (`lesson_reports.approved_at`); Build / Rebuild (`useBuildDraft`); Download all (`useClassReportDownload`). Back to `/teacher/class-reports`.
2. **Lifecycle strip** (pure, new): recording state from `recordedLessonState` over `class_recordings` + `class_recording_chunks` (last confirmed) + `lesson_monitor_reports` + `lesson_monitor_runs` (admin only, absent for teachers) ; Lark `class_recording_tracks.import_state`; draft `lesson_report_drafts.status`; approved `lesson_reports`; audio state `class_recordings.status/audio_deleted_at`. Words reused from `recordedLessonState.ts`.
3. **Lesson plan** (`LessonPlanPicker`, `session_lesson_plans`, `curriculum_lessons`). Staff.
4. **Photos** (`LessonPhotoCapture`, `lesson_report_photos`). Staff.
5. **Recording** (T-gated; others see the one-line notice):
   - Player and transcript: `body.lines` via `toReportView`; audio from `class_recording_chunks` (room) + `files.download`; `lesson.offset_s`; audio-gone from `class_recordings.status`. Line styling from `u` / `f`; speaker chip from `speakerOf` over `lesson_monitor_voice_groups` + `lesson_speaker_roster`.
   - Summary notes and flags with jump-to-time: `body.notes`, `body.flags`.
   - Talk time: `body.talk_time` (range + strip) only with `mics.teacher_worn`; otherwise the tap share (`lesson_speaker_marks` -> `markShare`) or word share, labelled by source as `LessonRecord` does.
   - Target words and structures: `body.targets`, `body.patterns`; unwritten bands `body.unwritten`.
   - Voices in this lesson: `VoiceGroups` unchanged (`lesson_monitor_voice_groups`, `lesson_monitor_name_voice_group`, `groupHints`).
   - Mic health (new, read-only): `body.mics.alignment`, `body.mics.swaps`, `body.coverage`, flags of kind `*_missing`, `teacher_mic_loud`, `recorder_gap`.
   - Report actions: pilot feedback (`lesson_monitor_report_feedback`), delete (`lesson_monitor_delete_report`).
6. **Transcript (other sources)**: pasted / older transcripts via `useSessionClassReport` (`class_transcripts`, read-time `confirmedMatch`), "Paste a transcript" and "Match transcripts" links. Staff of the class.
7. **Each child** (staff only, badge "Staff only"): attendance, points, word share, tapped seconds (`LessonRecord` rows); and, T-gated, monitor seconds from `body.mics.speaking.children_s` with "probably one of" per mic from `by_mic` worded as not a name. Never in any family path.
8. **The AI draft editor and approval** (unchanged sections of `TeacherLessonReportReview.tsx`): lesson, objectives, taught, words, structures, activities, gaps (staff), class focus, each child (with name moments, staff), end-of-lesson speaking grades (staff), parents, photos to share, quiz, approve.

On the list page `/teacher/class-reports`: a "Lesson monitor" strip, shown only when `lesson_monitor_my_classes` returns rows, holding "Target words for coming lessons" (`lesson_monitor_my_lessons`, `lesson_monitor_set_targets`), "Stop the monitor for <class>" (`lesson_monitor_set_class` off), and "Monitor reports without a lesson" (`lesson_monitor_reports` where `session_id` is null). A badge per row "transcript ready" from `lesson_monitor_reports.session_id` (T reads only).

### 8b. Admin "Voice Intelligence" (`/admin?tab=voices`, admin only)

All from `lesson_monitor_voice_overview()` unless noted. Numbers only, no names beyond the consent list the page already shows.

1. **Status bar**: snapshot age and stale rule (`snapshot.published_at`, `VOICE_RULES.staleHours`); engine and last run (`stats.health.engine/last_run`).
2. **Pipeline steps**: `nextSteps` (unchanged order).
3. **Consent and enrolment**: `children[]` status and `recorded_at`; `stats.enrolment` seconds and samples; state from `childRows`. Read-only; the action stays on the VM CLI (say so).
4. **Ground truth**: `groups` totals (answered, child / several / teacher / unknown, learned, waiting_to_learn), `by_week` trend (present, not rendered today), `by_class`.
5. **Model comparison**: `stats.accuracy` per model: n, threshold, right / wrong / not sure, verdict (`modelRows`); a precision-coverage curve from `sweep` per model, with the 98 % line (`VOICE_RULES.wrongPctLimit`); `shown_vs_blind` agreement (present, not rendered today); `settings.shown_model`, `thresholds`, `margin`, `group_min_s` as text. Caveat lines: answers needed (150), basis, groups made with ECAPA.
6. **Lark engine**: `stats.health.precision` (chosen threshold, precision, coverage, buckets by utterance length, basis), `stats.health.lessons` (tracks, residual ms or rejection per mic, processing minutes).
7. **Privacy panel (static text, no data)**: what never leaves the VM/device (section 5), where voiceprints live, how to delete (CLI commands from the runbook).

### 8c. Implementation packages (disjoint file lists)

| Pkg | Scope | Files it owns (creates or edits) | Conflict risk |
|---|---|---|---|
| **P1 Workspace data, pure** | Lifecycle composition and a T-gated "monitor view" adapter; tests | NEW `src/lib/lessonWorkspace.ts` (pure, no imports, wraps `recordedLessonState` logic by input, never edits it), NEW `src/hooks/useLessonWorkspace.ts` (reads only, as the caller, each source soft like `useSessionClassReport.ts:33-40`), NEW `scripts/pgtest/lesson-workspace.test.mjs` | Low: new files only. Adding the test to `scripts/pgtest/run.mjs` is a shared-file edit for the session lead |
| **P2 Recording panels** | Player + transcript, flags, targets, talk strip, mic health, per-child seconds (staff), monitor actions | NEW `src/components/lessonWorkspace/RecordingPanel.tsx`, `TranscriptPlayer.tsx`, `MonitorFlags.tsx`, `TargetWordsPanel.tsx`, `MicHealth.tsx`, `ChildSpeaking.tsx`, NEW `src/hooks/useLessonAudio.ts` (a copy of `usePlayer` from `TeacherLessonReports.tsx:252-276`, not an edit of it). Imports, never edits, `VoiceGroups.tsx`, `lessonMonitor.ts`, `lessonMonitorVoices.ts`, `useLessonMonitor.ts` | Medium: the imported files are edited by the lesson-monitor session almost daily (`VoiceGroups.tsx`, `lessonMonitorVoices.ts`, `lessonMonitor.ts` all changed 28 Nov). Import their exports as they are; ask that session before relying on a new field |
| **P3 Page integration (session lead)** | Mount P1/P2 in the canonical page, list-page monitor strip, breadcrumb fix, retire the pilot route to a redirect once P2 ships | EDIT `src/pages/TeacherLessonReportReview.tsx`, `src/pages/TeacherClassReports.tsx`, `src/lib/breadcrumbs.ts`, `src/lib/navSections.ts`, `src/App.tsx`, `src/pages/TeacherLessonReports.tsx` (last, to a redirect + "reports without a lesson"); NEW `src/components/lessonWorkspace/MonitorStrip.tsx` | High: `navSections.ts` 7 commits since 22 Nov, `TeacherLessonReports.tsx` and `TeacherLessonReportReview.tsx` 3-4 each; `App.tsx` is app-wide. One writer (session lead), rebased just before push; `breadcrumbs.test.mjs` and the lesson-report suites rerun |
| **P4 Voice Intelligence admin** | Sweep curve, shown-vs-blind, by-week, settings text, privacy panel | NEW `src/components/admin/voice/ModelCurve.tsx`, `GroundTruth.tsx`, `VoicePrivacy.tsx`; EDIT `src/components/admin/tabs/VoicesTab.tsx`, `src/lib/voiceAdmin.ts` (add pure readers only), `scripts/pgtest/voice-admin.test.mjs` | High: `VoicesTab.tsx` and `voiceAdmin.ts` changed on 28 Nov by the Lark work. Claim them with the lesson-monitor session first; add functions, do not change existing ones |
| (not proposed now) Recorder restyle | Token swaps in `DailyRecorder.tsx`, `session.ts`, `TeacherPhoneMic.tsx`, `RecordedInClass.tsx`, `LarkImport.tsx`, `SpeakerTapPanel.tsx`, `MicMapBoard.tsx` | - | Very high and capture-critical: `DailyRecorder.tsx` and `RecordedInClass.tsx` 6 commits each since 22 Nov, `controller.ts` 4. Leave to the recorder session; at most raw-colour to token swaps, with no layout or motion change, tested on a real lesson |

Per-file conflict risk for the scope (commits since 22 Nov 2026, from `git log`): high = `navSections.ts` 7, `DailyRecorder.tsx` 6, `RecordedInClass.tsx` 6, `TeacherLessons.tsx` 4, `TeacherPhoneMic.tsx` 4, `TeacherLessonReportReview.tsx` 4, `SpeakerTapPanel.tsx` 4, `controller.ts` 4; medium = `TeacherLessonReports.tsx` 3, `TeacherTranscripts.tsx` 3, `LarkImport.tsx` 3, `VoiceGroups.tsx` 3, `useLessonMonitor.ts` 3, `VoicesTab.tsx` 2, `voiceAdmin.ts` 2, `lessonMonitorVoices.ts` 2, `sessionClassReport.ts` 2, `useSessionClassReport.ts` 2, `session.ts` 2, `SetupWizard.tsx` 2, `LessonSpeakers.tsx` 2; low = `TeacherRecorder.tsx`, `TranscriptMatching.tsx`, `TeacherClassReports.tsx`, `StudentLessonReports.tsx`, `MicMapBoard.tsx`, `RecorderAdminPanel.tsx`, `LessonRecord.tsx`, `lessonMonitor.ts`, `recordedLessonState.ts` (1 each, but several of these changed on 28 Nov).
