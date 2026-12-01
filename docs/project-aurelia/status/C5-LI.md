Where I am / next step: DONE on `aurelia/c5-li` (from `9b4b961c`). R8-LI-AUTH Major 1 and Minors 1, 2, 3, 4, 5, 6 (my side), 7, 8, 10, 11 are fixed, with the capture shift found and fixed; code-reviewed (medium) and its findings fixed; every suite that reads these files passes. NOT run here: tsc, vite, eslint, bun, `run.mjs`, any preview server. Next for the lead: type-check and lint the combined code, run `run.mjs`, capture the URLs below, and take "Needs the lead".

# C5 LI: lesson intelligence and sign-in (corrective round 5)

Presentation, flow and wording only. No rpc, write, calculation, permission or edge function changed; no new read (the class's monitor switch comes from the pilot classes the workspace already reads, through the same cached query). Model-made text stays labelled ("Draft written by the AI") and staff-only until approved.

## What changed, per finding

- **Major 1 (the Report region's first screen said nothing about readiness)** - `src/pages/TeacherLessonReportReview.tsx`, `src/lib/lessonWorkspace.ts` (`reportReadiness`):
  - With a draft, the region OPENS with one strip: the state in one line and its next action, then the AI label and who sees it:
    - "2 things to fix before approving" + "Show me the first" (danger tint);
    - "Ready to approve" + Approve (on a desktop; on a phone the approval bar holds Approve, on the same first screen);
    - "Approved for families on 30 Nov 2026, 21:00";
    - also: "Not approved yet: the last try was refused" (+ Try again on a desktop), "Loading the class list…", "The class list could not be loaded…" (+ Load the class list again on a desktop), "Waiting for the lesson's details", and for a TA "Not approved yet".
  - Then the draft. "What this lesson covered" and "Lesson photos" follow it; with no draft they still come first (photos go in before Build).
  - On a phone Rebuild (and Download) keep their own width in a compact row (`HeaderActions`, outline `sm`); Build report with no draft keeps the full width.
  - The plan picker's empty line has an owner and a step: "The school has not added this book's lessons yet, so none can be chosen. The report is built from the lesson itself." (`LessonPlanPicker.tsx`).
  - The ready and problems states differ on the first screen (strip words, tint, action). Checked rendered in jsdom over the preview's fake client (scratch script, not in the repo): see the URL list.
- **Minor 2 (Ready twice beside a refusal; a failed lesson read said four times)**: the strip and the phone bar read ONE decision (`reportReadiness`). After a refusal neither says Ready; the bar says "Not approved yet" in ink with "Try again"; the page's error at Approve keeps no retry of its own (the one route is the Approve button, now "Try again"). A failed LESSON read is its own state: the header says it once with Try again; Each child, Approve and the bar wait for it in words, no second retry, and never blame the class list. The section's own line no longer repeats "Ready to approve" ("Nothing is left to fix. You will see what goes to families before anything is sent.").
- **Minor 3 (focus after a refusal)**: `ConfirmDestructiveDialog` puts focus back on the safe button ("Not yet") once the refusal and the end of busy arrive. The rendered dialog case now presses and blurs as a browser does, and fails on the C4 dialog (checked by disabling the fix).
- **Minor 4 (a raw `switch_off`)**: `abandonWords` (lessonWorkspace.ts) says the server's reasons in words ("The recorder was switched off for this class.", "The lesson was cancelled.", "A deletion was asked for.", "The recording never finished."); anything else is "The recording did not finish.", never printed. A recording stopped on purpose reads "Recorded in class: stopped" (state, tone and next step unchanged). The lesson's own teacher with no report is told "There is no lesson monitor report for this lesson." (`MonitorNotice` with `reportReadable`), and "What was recorded" drops "for this login" for them.
- **Minor 1 (the privacy line)**: `MONITOR_PRIVACY` (lessonMonitor.ts) adds AGENTS' other half: `noReport` ("With no report (a class not switched on for the monitor, or a run that was refused or failed), the 3-hour deletion does not apply: the audio is kept until the deletion date the school's recorder settings give every recording, or until someone asks for it to be deleted.") and `noReportHere` (the same for a lesson known to get none). No number of days (the recorder's setting is not read). The workspace says only what applies (`audioPrivacyOf`): deleted audio, where it went only; a saved report, where + the 3-hour deletion; a stopped/failed recording, a refused run or a class not switched on, only `noReportHere`; waiting or unseen, all three with their conditions. The class's switch is `monitorOnFor` over the pilot classes already read; a class switched off also turns "Waiting to be transcribed" into "It will not be transcribed: the lesson monitor is not switched on for this class on the lesson's day" (hook `select`, so the header chip agrees). The pilot reader keeps who may open a report in view and puts where, the 3-hour deletion and the no-report case behind "Where the audio goes".
- **Minor 5 (phone bar, dialog line)**: the bar bleeds to both edges (`-mx-8 px-8 sm:-mx-12 sm:px-12`: the shell's and the page's gutters together); the dialog's lines are `text-pretty`.
- **Minor 6 (VoiceGroups from outside)**: the frame moved to `src/components/lessonWorkspace/voiceGroupsFrame.ts`; the pilot reader now applies the same targets (44 px select, group and per-line Play, still saving mark); the per-line Play is new in both. The rest is the owner's (Needs the lead).
- **Minor 7 (Voices)**: the age in one unit ("Out of date: published 3 days ago"); the sentence no longer repeats "older than 36 hours"; the basis note and "Details for the developer" are on the kit's disclosure (`ServerDetails`); region tiles six in a row only from 2xl, so "Partly out of date" does not wrap; Refresh is a compact outline button on a phone.
- **Minor 8 (Voices' Privacy region)**: names every enrolment key and says the roll-call ones arrive with that update, so it is true before and after `20261130210000`. `voice-admin.test.mjs` reads the key list from the newest publish check and fails if a key is not named.
- **Minor 10 (reset's access-card link)**: the reason stays plain text; "Use my access card →" (new copy key `reset.expiredCardLink`, Vietnamese draft "Dùng thẻ truy cập của tôi") is a brass, underlined, 44 px link.
- **Minor 11 (feedback reasons below the fold)**: the reasons (and the could-not-send message) stand at the top of the form and take focus when Send is pressed, scrolled to at the motion level; fixing a field never moves focus. Rendered in `signup-form.test.mjs`.
- **Craft**: "Staff only" sits beside its heading (Section action), not on a line of its own.
- Minor 9 (Back trap, reset's signed-out notice): already fixed by the lead in `24fcc1f9` (`Index.tsx`, `useAuth.tsx`); not touched.

## The `c4li-record-failed` shift (task 3): found and fixed

Checked in Chromium (the Browser pane's still-loaded preview tab, by script): on the Recording region, `scrollIntoView` on "What was recorded" scrolled `<main>` by 282 px as well as the document, and with no page translate (as under reduced motion, the captures' setting) the document scrolled 274 px past the end of the shell into blank paper. The cause: the transcript's scroll box (`TranscriptPlayer.tsx`, `lg:overflow-y-auto`) was not positioned, so its lines' `sr-only` words (absolutely positioned) had their containing block outside it and were NOT clipped: the lines scrolled out of the box still stretched the page. With the box `relative` (now), `<main>` has no overflow and the document stops at the shell's end (measured: 0 px past it). Every `scrollIntoView` on that region (the page's jumps, the preview's) over-scrolled the same way. The Report region's own `jumpTo` (lr-approve, lr-children, lr-quiz) scrolled only the document and never past the end. The admin capture had no transcript player, so if `c4li-record-failed` still shifts after this, it is the capture tool: recapture it beside `c5li-record-jump`.

## Preview: every URL (no click; the preview presses and scrolls itself)

Base `http://localhost:8091/?screen=<id>`; phone `/phone.html?w=390&h=844&q=screen%3D<id>`; add `&theme=dark` for dark; `&at=<element id>` scrolls elsewhere. Fixtures: `preview/visual-ux/screens/c5li.ts`, registered in `screens/index.ts`.

| Screen | What it shows (first screen unless said) |
|---|---|
| `c5li-report` | "Ready to approve" first, Approve beside it (desktop) / in the bar (phone) |
| `c5li-report-problems` | "2 things to fix before approving" + "Show me the first" first; differs from `c5li-report` |
| `c5li-report-approved` | "Approved for families on <date>" |
| `c5li-report-changed` | approved, then the title edited on the page: "Changed since it was approved: approve again to share the changes" |
| `c5li-report-refused` | after a refusal: "Not approved yet: the last try was refused" + Try again; bar "Not approved yet" + Try again |
| `c5li-report-refused-approve` | the same, at Approve and share: the error with Details and no retry of its own |
| `c5li-approve-refused-dialog` | the refusal in the dialog, focus on "Not yet" |
| `c5li-classlist-loading` | "Loading the class list: Approve is ready once it has loaded" |
| `c5li-classlist-failed` | "The class list could not be loaded…" + Load the class list again (desktop) |
| `c5li-lesson-failed` | header: "This lesson's details could not be loaded" + Try again; region: "Waiting for the lesson's details" |
| `c5li-recording-stopped` | "Recorded in class: stopped. The recorder was switched off for this class. 21 min…" + "There is no lesson monitor report for this lesson." |
| `c5li-processing-saved` | where the audio goes + the 3-hour deletion |
| `c5li-processing-waiting` | all three sentences, each with its condition |
| `c5li-processing-stopped` | only "No lesson monitor report is made for this lesson…" |
| `c5li-processing-off` | the class switched off: "It will not be transcribed…" and only the no-report sentence |
| `c5li-processing-deleted` | only where the audio went |
| `c5li-record-jump` | Recording, jumped to "What was recorded" with the transcript on the page: no blank paper |
| `c5li-monitor` | pilot reader: who may open a report; "Where the audio goes" closed |
| `c5li-monitor-privacy` | the same, opened |
| `c5li-voices-stale` | "Out of date: published 3 days ago", one paragraph, tiles that do not wrap |
| `c5li-voices-basis` | "What these figures are" opened |
| `c5li-voices-fail` | "Details for the developer" opened (the kit's disclosure) |
| `c5li-feedback-refused` | /feedback after Send with nothing filled: the reasons at the top, focused |
| `c4li-reset-failedlink` | (existing) the failed link with "Use my access card →" |
| `c4li-reset-signedout` | (existing) now shows the reset page's own signed-out notice (lead's `24fcc1f9`) |

Rendered in jsdom over the fake client (scratch script `c5li-render-screens.mjs`, not in the repo): every c5li screen shows its words; the presses run (dialog focus on "Not yet", the feedback alert focused, the disclosures open).

## Code review (medium) and what it changed

Seven findings, all in my diff, all taken:
- (important) After a refusal the strip's Approve was enabled while the class list loaded or had failed: a refusal is now said only once the class list is in hand (the class list's state comes first), and the strip's Approve waits for it.
- (important) Once approved, the strip said a green "Approved for families on <date>" even after edits on the page. Edits are saved nowhere until Approve, so the page knows: an edit sets "changed" ("Changed since it was approved: approve again to share the changes", neutral; bar "Changes not shared yet" + Approve again); loading a run and approving clear it.
- A TA was told "when you approve again": the TA's lines name the class's teacher.
- Two filled Approves on a desktop: the strip's is an outline (the region's one filled button stays at the end of the draft).
- "not switched on ... on the lesson's day" read today's switch as the lesson day's: now "not switched on for this class".
- Voices' stale sentence began with a dangling "So": it stands on its own.
- The phone bar's margins assume the shell's and the page's gutters (32 / 48 px): true wherever this editor is mounted (Layout `main` + `Page`); said in the code comment. Not changed further.

## Suites (run directly, final run on the branch head)

`lesson-workspace` 610, `lesson-report-navigation` 4, `voice-admin` 155, `signup-form` 43, `lesson-monitor-view` 48, `lesson-monitor-voices-view` 28, `navigation-reachability` 113, `session-class-report` 73, `lesson-report-view` 22, `lesson-report-batch` 24, `recorded-lesson-state` 53, `scripts/finance-reception-navigation.test.mjs` 2 (it bundles the preview, c5li.ts included). All pass, none failed.

Tests changed for an intended change (disclosed; R8 asked for the first two): the rendered dialog case presses and blurs as a browser does and checks focus on "Not yet"; `voice-admin` reads the newest publish check's enrolment keys; the workspace suite's Processing source check follows the new rule, plus cases for `reportReadiness`, `abandonWords`, `audioPrivacyOf`, `monitorOnFor`, the switch in the lifecycle and the page's order; `signup-form` checks the reasons are first and focused.

## Needs the owner

- **Open decision 5 (`HANDOFF.md`, recorder privacy wording)**: please confirm the two new sentences (`noReport`, `noReportHere`) with the C4 ones.
- **Vietnamese draft**: "Dùng thẻ truy cập của tôi" (reset's "Use my access card").

## Needs the lead

1. Type-check, eslint and `run.mjs` on the combined code; capture the URLs above at 1280 and 390, light and dark (R8 could not see the pilot, Voices at 390 or dark).
2. **Major 2 (another session's file)**: `src/lib/lessonMonitorVoices.ts:35` (`VOICE_WORDING.intro`) still says the teacher's answers "teach the laptop each child's voice"; its header comment (`:4`, "The overnight job") and `VoiceGroups.tsx:16` ("known to the laptop") too. Suggested: "Your answers also teach the lesson monitor each child's voice (only children whose parents agreed to voiceprints)." Not touched.
3. **VoiceGroups (another session's)**: `min-h-hec-target` on its select and every Play, "Saving…" in words instead of `Loader2 animate-spin`, `flat`/`headingAs` props; then `voiceGroupsFrame.ts` can go.
4. **`src/lib/recordedLessonState.ts:124` (recorder's file)** prints the same raw `abandon_reason` ("The recording failed (switch_off).") on the recorder's own lists; `abandonWords` in lessonWorkspace.ts could be reused there.
5. **Shared, found while measuring**: `.hec-page-enter` (index.css) animates `translate` with fill `both`, so after the entrance every `Page` keeps `translate: 0 0`, which makes it the containing block for its `position: fixed` descendants at motion full/calm: the phone's CompactPlayer (`RecordingPanel.tsx`, `fixed`) and the PDF stage then sit relative to the Page, not the screen. Suggested: fill `backwards` (or `to { translate: none }`). Captures force reduced motion, so they never show it.
6. Carried, not mine: the shell strip's fade (Layout), the paper mark (no vector), the shell's round mark, press compression keyed to `useMotionLevel()` (`button.tsx`), playhead isolation (R5 Minor 8), the Lark card.
