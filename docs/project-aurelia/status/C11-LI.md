Where I am / next step: DONE on `aurelia/c11-li` (cut from main `acb2f5a6`), every file committed. Items 1-4 and the lead's later note (low-confidence transcript contrast) are in. Next for the lead: integrate, run `run.mjs` on the combined code, take the shots below (each says what the image must show), add the PREVIEW_SCREENS row and decide the lead-only lines at the end.

# C11 LI: lesson intelligence and system screens (corrective round 11: R14-LI-AUTH, R14-TEACHER N1, the owner's checkpoint 13 review)

Presentation and flow only, except item 2 (a dead fallback removed). No migration, edge function, write, calculation or permission changed. Nothing reaches a family before a teacher approves.

## Can any path approve over an approval the page did not just read? (self-review of `acb2f5a6..HEAD`)

No, and no new path.
- `approve.mutateAsync` still has one caller, `confirmApprove`, after a read made in that same press, compared with `sameMoment` to the approval the dialog was opened from, sending that read's `approved_at` exactly as PostgREST gave it.
- The hook now sends only `approve_lesson_report_if_unchanged` (the callback ignores the name it is asked for and calls the guarded function); `sendApproval` throws any error as it came, PGRST202 included, and calls nothing else. `approve_lesson_report` is named nowhere in `src/` (money-write-paths would fail on a new caller).
- Minor 5 moved only WHEN the approver's name is read on a stop: inside the still-open, busy dialog (Cancel and Escape are disabled while busy), before it closes. A stop still sends nothing; `onApprove` still decides every dialog from a fresh read.
- The strip's new Details (database refusal) is words; the readiness kinds that decide whether Approve is offered are unchanged except the `short` line of `refused` (a word change).

## What changed

1. **R14-TEACHER N1, one frame for "Class notes & reports".** Lesson reports (`TeacherClassReports.tsx`), the Lesson monitor (`TeacherLessonReports.tsx`) and a lesson report (`TeacherLessonReportReview.tsx`) are `Page variant="workspace"`, as the Journal, Exam reports and Level defence are, so the Page the shell measures is the same width on every tab and the strip stands still. Their content sits in `SECTION_READING_COLUMN` (new `src/components/lessonReports/sectionColumn.ts`): the old reading Page's content width (`max-w-4xl` less its 32 px gutters = 52rem; below `lg` the column is narrower anyway, so nothing reflows), starting at the frame's left edge where the strip and the h1 start, with the Page's own rhythm inside. The two list pages take the section's eyebrow for teachers ("Class notes and reports", as the Journal and Exam reports say it; none for an admin, who reaches Lesson reports as one menu entry with no strip), so their titles stand where the siblings' do; a lesson report keeps Back in that place. Every state is otherwise as it was.
2. **R14 Minor 1, the dead fallback.** `sendApproval` calls only the guarded function; `APPROVE_RPC`, `isMissingFunction`, `ApprovalSent.guarded` and `useApproverName` are gone (nothing imported it); the stale "until the migration is pasted" comments say the guarded function is live since 4 Dec 2026. `money-write-paths` unpins `approve_lesson_report` with a comment why (its only caller was this fallback; a new caller fails as a new RPC). `lesson-report-approval`: PGRST202 is thrown as it came, one call only, no fallback symbol exported, the hook names only the guarded function; `lesson-workspace`: the page and its hook name no other approval. The two `useApproverName` mocks are gone. The preview's `c1li.ts` comment no longer describes a fallback (its fake schema already holds the guarded function).
3. **R14 Minor 3, the error page** (`ErrorBoundary.tsx`, `copy/shell.ts`): centred like the loader and offline (`grid min-h-screen place-items-center`, the reloading state too); the actions in two rows by role, the filled button with its partner first, then the ways out (Back, Go to my home page), so no button sits alone by accident; "The app was updated" wears the offline screen's neutral disc with `RefreshCw`, a crash keeps the red `CircleAlert`; the plain body reads "Reload the page, or try again. ..." above the filled Reload (VI draft "Hãy tải lại trang, hoặc thử lại. ..."). `chunk-reload` renders each: the order, the two rows (plain, Lark, with Back), the disc (update vs crash), the centring (page and reloading state).
4. **R14 Minor 4, words.** "Check every line before approving." only while the page can lead to an approval (a person who can edit, not approved with nothing new); otherwise "The AI wrote this from the records." The lesson monitor pointer's link stands on its own line under the sentence (its 44 px box no longer stretches the paragraph's line). The bar's short line after a refused Approve again: "Approving again was refused" (the strip's title is unchanged, so c9li's plans, which wait for the title, need no change; c9li's comment names the new line). `MOTION_SYSTEM.md` §5 now says Off also sets every element's animation and transition durations to 0.01 ms and stops the button's press.
5. **R14 Minor 5, the wait after a stop.** On the dialog's own stop and on the guard's PT409, the approver's name is read while the dialog is still open and says "Approving…" (the same read, the same 4 s cap), so the dialog closes onto the whole notice: who approved, "Nothing was sent." and the strip's state in one change (`flushSync`), and the strip takes focus after it. `stopping` stays (it also holds the notice the page's own background read may produce while the dialog is open). Rendered case I: a 1 s name read keeps the dialog busy with nothing said or focused under it; the strip's focus comes only once its live region holds "While this page was open, Thầy Sơn approved this report. Nothing was sent.", said once.
6. **R14 process note, the two identical captures.** When the DATABASE refused the approval (APPROVAL_CHANGED), the strip keeps its message behind "Details", outside the notice's live region (the notice is still spoken whole); nothing when the page's own check stopped it. Rendered cases E (Details with the message, not in the live region) and H (no Details on the own-check stop).
7. **The lead's note (owner's checkpoint 13 review, Medium): low-confidence transcript contrast.** `opacity-60` on a line that may not be speech (4.39:1) and on its caption (2.97:1 light, 3.98:1 dark) is gone from all three transcripts: the Recording region (`TranscriptPlayer.tsx`, timed and untimed lines), What was recorded (`LessonRecord.tsx`) and the lesson monitor's reader (`TeacherLessonReports.tsx`). One rule, `FADED_LINE_CLASS = "italic text-hec-ink-soft"` in `lessonMonitor.ts`; the caption keeps the secondary ink, upright; LessonRecord and the reader now say "(may not be speech)" too, with the words for a screen reader; the legend says "In italics". Unsure lines keep the faint ink. Measured from `src/index.css`: secondary ink 6.94-8.31:1 light, 8.03-9.96:1 dark; faint ink 5.14-6.15:1 light, 5.90-7.32:1 dark, on surface, sunken, paper and raised. `lesson-workspace` measures the 16 pairs from `index.css` (>= 4.5:1), and fails on opacity on a low-confidence line in any of the three files.

## Shot lines for `c14-shoot.mjs` (base as before; the page clock pinned to Wed 2 Dec 2026 15:00 Hanoi)

The `c11li-*`, `c9li-*`, `c8li-*` ids are "planned" (c14's pattern matches c11li); the `c10li-sys-*` lines keep their `wait=`; `c6-journal-class-note` settles on the default wait.

```
li c11-n1-journal-1280 1280 screen=c6-journal-class-note
li c11-n1-list-1280 1280 screen=c9li-list
li c11-n1-monitor-1280 1280 screen=c9li-monitor
li c11-n1-report-1280 1280 screen=c9li-phone-approved
li c11-n1-journal-1440 1440 screen=c6-journal-class-note
li c11-n1-list-1440 1440 screen=c9li-list
li c11-n1-monitor-1440 1440 screen=c9li-monitor
li c11-n1-report-1440 1440 screen=c9li-phone-approved
li c11-list-390 390x844 screen=c9li-list
li c11-stale-approved-1280 1280 screen=c9li-stale-approved
li c11-stale-stopped-1280 1280 screen=c9li-stale-stopped
li c11-stale-db-refused-1280 1280 screen=c11li-stale-db-refused
li c11-stale-db-refused-390 390x844 screen=c11li-stale-db-refused
li c11-phone-refused-again-768x1024 768x1024 screen=c9li-phone-refused-again
li c11-record-what-1280x2000 1280x2000 screen=c11li-record-what
li c11-transcript-low-1280 1280 screen=c11li-transcript-low
li c11-transcript-low-dark-1280 1280 screen=c11li-transcript-low&theme=dark
li c11-transcript-low-390 390x844 screen=c11li-transcript-low
li c11-voices-fail-390 390x844 screen=c8li-voices-fail
li c11-voices-390 390x844 screen=c9li-voices
sys c11-error-1280 1280 screen=c10li-sys-error 1 wait=9000
sys c11-error-dark-1280 1280 screen=c10li-sys-error&theme=dark 1 wait=9000
sys c11-error-back-1280 1280 screen=c10li-sys-error&back=1 1 wait=9000
sys c11-error-390 390x844 screen=c10li-sys-error 1 wait=9000
sys c11-error-update-1280 1280 screen=c10li-sys-error-update 1 wait=9000
sys c11-error-update-390 390x844 screen=c10li-sys-error-update 1 wait=9000
sys c11-error-lark-1280 1280 screen=c10li-sys-error-lark 1 wait=9000
sys c11-error-lark-back-1280 1280 screen=c10li-sys-error-lark&back=1 1 wait=9000
sys c11-error-lark-update-390 390x844 screen=c10li-sys-error-lark-update 1 wait=9000
sys c11-error-recording-390 390x844 screen=c10li-sys-error-recording 1 wait=9000
```

What each must show:
- `c11-n1-*`: the section strip's first tab ("Journal") and the h1 at the SAME x on all four pages at 1280 (the Journal's: label about x 292, h1 about x 288) and again at 1440; the h1 under the eyebrow "CLASS NOTES AND REPORTS" on the Journal, Lesson reports and Lesson monitor; the lesson report's Back where the eyebrow is. The lists and the report read as wide as before, from the left edge.
- `c11-stale-approved-1280`: under "Nothing here needs approving", the sources line ends "The AI wrote this from the records." (no "Check every line before approving").
- `c11-stale-stopped-1280`: the notice with "Nothing was sent." and NO Details. `c11-stale-db-refused-*`: the same notice, then an open "Details" with "APPROVAL_CHANGED: the report was approved again since this page read it". The two are no longer the same picture.
- `c11-phone-refused-again-768x1024`: the bar's line "Approving again was refused".
- `c11-record-what-1280x2000`: What was recorded OPEN (Hide, not Show), "Share of talk time" with "You: about 52-62 % of speaking time; others: about 38-48 %."; further down (if in frame) "Still only in the lesson monitor: …" with "Open the lesson monitor" on its own line.
- `c11-transcript-low-*`: the Transcript at the top, its box scrolled to "mm the elephant" (unsure: faint ink, "(unsure)") and "(sound)" in italics with "(may not be speech)" upright; no faded text, light and dark. Measure: every word >= 4.5:1.
- `c11-voices-fail-390`: Admin > Voices with "The voice figures could not be read" and one retry; `c11-voices-390`: Refresh on the title's line.
- `c11-error-*`: centred on the screen at 1280 (as offline and the loader); two rows of actions: Reload + Try again, then Go to my home page (and Back with `&back=1`); the plain body begins "Reload the page, or try again."; `-update-`: the neutral grey disc with the refresh arrow, not the red alert; `-lark-`: Try again + Reload (pauses the Lark upload) in the first row, Back alone in the second only with `&back=1`.

## Not done, and why

- R14 Minor 2 (the section strip's cue at 768 and 390): `SectionTabs.tsx` is the lead's.
- `larkCarryOn`'s verb: the Lark block of `lessonWorkspace.ts` is another session's.
- The mark as an inline vector (sign-in and system screens' craft): needs the logo's vector artwork; only the PNG exists.
- `DetailsDisclosure` into the kit (lead-only), `voiceGroupsFrame.ts` and VoiceGroups' saving mark (another owner's), the whole-draft `structuredClone` per keystroke and "replace" worded several ways: not in this round's list.
- KNOWN_ISSUES B8 (the tools tab over the column's last 12 px): the lead's.

## Lead-only lines and other owners

- No lead-only file was edited.
- The section's eyebrow is now "Class notes and reports" on the Journal, Exam reports, Lesson reports and the Lesson monitor, but Level defence (`LevelDefenseTab.tsx`, ADM) says "Class notes & reports": one word for the owner of that file. Exam reports draws its heading only on some routes (`ExamReportsManager`'s `pageHeading`).
- `preview/visual-ux/screens/index.ts`: one import and one spread line (`C11LI_SCREENS`), as every round's; on a merge keep every round's lines.
- For `docs/project-aurelia/PREVIEW_SCREENS.md`, a row: `c11li-*` (C11 LI) | teacher | `/teacher/lesson-report/<id>` (`?view=recording` / `report`) | `&theme=dark` | `TeacherLessonReportReview.tsx`, `ReportReadiness.tsx`, `LessonWorkspace.tsx`, `LessonRecord.tsx`, `TranscriptPlayer.tsx` | What was recorded opened; the database's refusal with its Details; a low-confidence transcript line.

## Suites (run directly on the branch head)

`lesson-workspace` 832 passed (new: no fallback; A's sources line; I, the stop's wait inside the dialog; E/H, the database's Details; the low-confidence inks and no opacity), `lesson-report-approval` 72, `voice-admin` 157, `lesson-monitor-voices-view` 28, `lesson-monitor-view` 49, `navigation-reachability` 120, `signup-form` 43, `preload-sign-in` 34, `public-paths` 27, `csp-headers` 12, `money-write-paths` 20, `chunk-reload` 27 (new: order, rows, disc, centring), `nav-sections` 39, `teacher-pages-c1` 165, `lesson-report-navigation` 4, `session-class-report` 73, `lesson-report-view` 22, `lesson-report-batch` 24, `recorded-lesson-state` 53, `register-draft` 201, `lark-imports` 58, `schedule-grid-c6adm..c9adm` 63 / 43 / 75 / 81, and `node --test scripts/finance-reception-navigation.test.mjs` 2 (bundles the preview, c11li.ts included). Not run: `lesson-reports.test.mjs` (run.mjs only; it reads no removed export), bun suites (`aureliaMotion.test.ts` reads none of my changes). Parse check clean on every changed .ts/.tsx; `node --check` on every changed .mjs. App type-check (`tsc --noEmit -p tsconfig.app.json`, the repo TypeScript, 1550 files under `src/` loaded): clean, no diagnostics.
