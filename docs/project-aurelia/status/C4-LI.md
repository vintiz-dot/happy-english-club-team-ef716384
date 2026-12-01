Where I am / next step: DONE on `aurelia/c4-li` (from `1bc496e1`). R7-LI-AUTH Major 1 and Minors 1, 3, 4, 5, 6, 8, 10, 11, 12 are fixed, with R6 Minors 6 and 12 and the cheap "raise the score" items; the states R7 could not see are preview screens of their own (below). Code-reviewed (medium) and every suite that reads these files passes. NOT run here: tsc, vite, eslint, bun, `run.mjs`, any preview server. Next for the lead: type-check and lint the combined code, run `run.mjs`, capture the URLs below, and take the "Needs" items.

# C4 LI: lesson intelligence and sign-in (corrective round 4)

Presentation, flow and wording only. No rpc, write, calculation, permission or edge function changed. Model-made text stays labelled and staff-only until approved; speaking seconds stay staff-only; no voiceprint leaves anything. One new READ: the lesson monitor's page reads `lesson_monitor_settings.report_days` with the workspace's own soft read (`useMonitorReportDays`), as the caller, so it can say the report window instead of a fixed 30 days.

## What changed, per finding

- **Major 1 (privacy line):** one wording, `MONITOR_PRIVACY` in `src/lib/lessonMonitor.ts`, said on both pages:
  - the pilot reader's line (`TeacherLessonReports.tsx`): who can open reports (the database's rule), where the audio goes, when it is deleted, and the report window only as read (`reportsDeletedAfter`, nothing when unread);
  - the workspace's Processing region (`ProcessingLifecycle.tsx`), under the audio line, only when the lesson has a recording.
  - The sentences, only the owner's facts from AGENTS.md: "The school's lesson monitor runs on a cloud server (an Oracle virtual machine). For a class it is switched on for, it takes each recorded lesson within a few minutes of the recording finishing, and sends the audio to transcription services (Groq and Cloudflare) to write the transcript." / "The lesson's audio is due for deletion 3 hours after its report is saved. The deletion waits while a teacher is holding the lesson to add Lark mics, or while a left-out mic file waits for a decision." No encryption, no laptop, no night, no fixed days.
  - Also untrue and fixed: "Stop the pilot" said "30 days pass" (now the window as read, or "until the school's time for keeping them ends"); the empty list said "the morning after" (now "a few minutes after"); Voices' setting-up steps said "the laptop", "overnight" and printed `voice_admin.py` (now the monitor publishes after each run, the voice roll call, within minutes).
- **Minor 1 (dialog busy):** `ConfirmDestructiveDialog` no longer hands its promise to Button, so the busy label is the button's own words ("Approving…", "Deleting…") with a still hourglass, `aria-busy`, and a polite status line. Props and tones unchanged; `ConfirmDialog` is an alias. `button.tsx` untouched.
- **Minor 3:** "Ready to approve" only with nothing to fix AND the class list read. While it loads: "Loading the class list. Approve is ready once it has loaded." A failed read: an `ErrorState` with Try again above Each child, a line with "Load the class list again" at Approve, and "Try again" in the phone bar. A failed lesson read is an `ErrorState` (never "Lesson not found").
- **Minor 4:** one filled button per region: "Take photo" and the plan's "Add" are outline; an accepted name suggestion is a pressed outline with a tick on a leaf tint. On the pilot's feedback, the chosen answer is the same pressed outline (Save is the filled one).
- **Minor 5:** every field's spoken name starts with its visible label and says which child, objective, gap, question, photo or item ("Highlight, Minh Anh", "Hint in Vietnamese, question 2", "Accept the name suggestion at 5:12 for Minh Anh"). `aria-label="Title"` / `"Points"` / `"Summary"` are kept (the navigation suite and `jumpTo` use them). The photo tool's two fields have visible names.
- **Minor 6:** a failed read of the class's book is "The class's course book could not be read" with Try again.
- **Minor 8 (Voices):** `reliabilityVerdict` (voiceAdmin.ts): on stale figures "Met the bar on 27 Nov 2026" in neutral with a clock and "Out of date: published 3 days ago" beside it; never green. The stale / missing sentence is folded into the published line under the header (one paragraph above the tiles). Tile words that fit ("Partly out of date", "No figures"), icon on the first line. Each "Back to the regions" is named by its region; Refresh has its icon.
- **Minor 10:** the list's download says the editor's words ("Building 3 of 12…", `downloadBusyLabel`), a still hourglass, no spinner; a failure toasts the house's words and shows the server's message behind Details beside the button (`DownloadFailed`), also under the editor's header. Each row's button is named with its lesson.
- **Minor 11:** the rating is five native radios (named "3 stars" + "3 sao"), like "I am a…"; Send lists every problem in one alert. The insert row is unchanged.
- **Minor 12 / R6 Minor 6:** two suites now RENDER instead of reading source: the dialog's busy state (`lesson-workspace.test.mjs`, the real dialog in jsdom; it fails on the C3 dialog) and the editor with the class list failed / loading / read (`lesson-report-navigation.test.mjs`). The feedback form is rendered too (`signup-form.test.mjs`).
- **R6 Minor 12:** in the workspace, VoiceGroups' "Another child" list and each group's Play buttons are 44 px and the saving mark stands still (from the workspace's frame; see Needs the lead 3).
- **R7 "raise the score":** the count of problems near the top of the Report region on desktop ("2 things to fix before approving." + "Show me the first"); the list's description is one line on a phone; the pilot's Target words and Stop the pilot are Sections with four states; the speaker strip says its seconds once (R5 Minor 7, rest).

## Lines near a write or an auth call (behaviour unchanged)

- `TeacherLessonReportReview.tsx`: `buildApproval(...)` and `approve.mutateAsync(args)` byte-identical (the suite holds it); `onApprove` still returns without `records.data`. Approve's `disabled` now reads `classList !== "ready"` (= `!records.data`, said in words).
- `ConfirmDestructiveDialog.tsx`: `await onConfirm()` once, as before; only the click wiring and the busy rendering changed.
- `TeacherLessonReports.tsx`: `save.mutate`, `del.mutate`, `stop.mutate`, the targets' `save.mutate` unchanged; only their failure wording.
- `ReceptionFeedback.tsx`: the insert is byte-identical; validation runs both checks before it.
- `ClassReportDownload.tsx`: `downloadClassReports` unchanged; the hook adds a `failure` state.
- `LessonPlanPicker.tsx`: the book read now throws on `error` (a read, no write).

## Preview: every URL (no click; the preview presses and scrolls itself)

Base `http://localhost:8091/?screen=<id>`; phone `/phone.html?w=390&h=844&q=screen%3D<id>` (nothing else to encode). Add `&theme=dark` for dark. `&at=<element id>` scrolls elsewhere (lr-approve, lr-children, lr-quiz). Fixtures: `preview/visual-ux/screens/c4li.ts`, registered in `screens/index.ts` (one import, one spread).

| Screen | What it shows |
|---|---|
| `c4li-report` | The Report region (the workspace's default) with a draft that has nothing to fix: "Ready to approve" |
| `c4li-report-problems` | C3's problem draft (an undecided name suggestion and an empty quiz): "2 things to fix before approving." under the draft's status (desktop), the phone bar's "Show me" |
| `c4li-approve-busy` | Approve pressed, then "Approve and share"; the approval never answers: "Approving…" in words, no spinner |
| `c4li-approve-failed` | Refused by the database: the dialog stays open with "It did not work." |
| `c4li-approve-failed-page` | Then "Not yet": the page's "The report was not approved" with Details (scrolled there) |
| `c4li-classlist-loading` | The class list never answers: "Loading the class list…" at Approve (scrolled there), Approve disabled |
| `c4li-classlist-failed` | The class list fails: the error with Try again above Each child (scrolled there); `&at=lr-approve` for Approve's line |
| `c4li-record-failed` | The office on Recording with the record's reads failing, scrolled to "What was recorded" |
| `c4li-recording-abandoned` | The teacher; the recorder abandoned the recording: "Recorded in class: failed" |
| `c4li-voices-stale` | Voices on figures 80 hours old; `#voice-reliability` lands on the dated, neutral verdict |
| `c4li-reset-switch` | Reset form; another account signs in at 1.5 s: passwords cleared, the change said |
| `c4li-reset-signedout` | Reset form; the device signs out at 1.5 s: the app goes to SIGN-IN (Needs the lead 5) |
| `c4li-reset-failedlink` | The provider's failed link: "expired or was already used" and "Request a new link", no form |

I rendered each one in jsdom over the fake client (a scratch script, not in the repo): all but `c4li-reset-signedout` show their words; that one leaves the page as described.

`fakeSupabase.ts` (additive): the two reset screens recover like `auth-reset`; `&switch=1` / `&switch=2` send SIGNED_IN for another account / SIGNED_OUT at 1.5 s.

## Suites (run directly)

`lesson-workspace` 576, `lesson-report-navigation` 4, `voice-admin` 153, `signup-form` 41, `lesson-monitor-view` 48, `lesson-monitor-voices-view` 28, `navigation-reachability` 113, `session-class-report` 73, `lesson-report-view` 22, `lesson-report-batch` 24, `recorded-lesson-state` 53, `scripts/finance-reception-navigation.test.mjs` 2 (it bundles the preview). `lesson-reports` needs `run.mjs`'s migration arguments (not run).

Tests changed for an intended change: the workspace's "no panel repeats the audio claims" (the claims now come from one place); its source-text "no spinner" (replaced by the rendered dialog); the navigation suite's mocks (the new read, `DownloadFailed`, a `READY` draft, `DocumentFragment`); voice-admin's tile word and named "Back to the regions"; signup-form's "asks in place" (both problems at once).

## Code review (medium)

It reviewed the diff against the newer `origin/main`, so its 10 findings are all in other sessions' files, none in mine: `Tuition.tsx:216` (left child's link swapped while the role loads), `childSelection.ts:584` (owing badge from an empty later bill), `AttendanceDrawer.tsx:364` (success toast after a refused Held), `:153` (proof lock lost for a blank name), `:878` (title focus outline), `TeacherJournalViewEnhanced.tsx:219`, `PageContext.tsx:99`, `TeacherLeaderboards.tsx:34`, `HomeworkGradingList.tsx:926`, `Layout.tsx:103` (sidebar scroll runs before the menu exists). Passed to the lead for their owners. My own diff I re-read line by line; nothing open.

## Needs the owner

- **Open decision 5 (`HANDOFF.md`, recorder privacy wording):** please confirm the two `MONITOR_PRIVACY` sentences above. They say only what AGENTS.md records; HANDOFF's row still mentions a migration that "keeps it up to 7 days", which these sentences do not repeat.
- **Vietnamese drafts:** "Bạn đánh giá thế nào? (không bắt buộc)" and the stars' "N sao" (feedback form).

## Needs the lead

1. Type-check, eslint and `run.mjs` on the combined code.
2. Minor 2 (the classroom-tools button over the phone approval bar) is another builder's; Minor 7 (the Lark "Mic files left out" card: a shadcn Card, 36 px buttons, a raw AlertDialog that closes before the server answers) is another session's (`LarkLeftOutFiles.tsx`). Not touched.
3. VoiceGroups (`src/components/lessonMonitor/VoiceGroups.tsx`, another session's): its owner should make the select and Play buttons `min-h-hec-target` and drop the `Loader2 animate-spin` for "Saving…" in words; the workspace's frame does it from outside until then.
4. R6 Minor 9 / R7 Minor 9 (sidebar hides the active entry): the lead's `Layout.tsx`; the review also notes its new scroll effect runs before the menu is drawn.
5. Found while making the reset preview: on SIGNED_OUT the app's `AuthProvider` (`src/hooks/useAuth.tsx:52-56`) navigates to `/auth`, so the reset page's own "This device is no longer signed in" notice (C3) is replaced at once by the sign-in page. Safe (nothing is sent), but the notice is effectively unreachable. Decide whether the reset route should be exempt from that redirect.
6. Not done (need an asset or another owner): the paper mark as an inline SVG (R5 Minor 13; no vector of the logo exists to draw from), the shell's round favicon (Layout), press compression keyed to `useMotionLevel()` (`button.tsx`), playhead isolation (R5 Minor 8, rest), captures of the loader, offline and error screens.
