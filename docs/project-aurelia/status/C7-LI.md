Where I am / next step: DONE on `aurelia/c7-li` (cut from main `208b345d`). R10-LI-AUTH Major 2, Minors 1, 2, 3, 4, 5, 7 and 8 are fixed in my files, the header chip craft item too, and the states are capturable at first paint from the URL alone (`preview/visual-ux/screens/c7li.ts`, no scroll, no lift). Suites run directly: all pass (list below). NOT run here: tsc, vite, eslint, bun, `run.mjs`, any preview server, any capture. Next for the lead: type-check and lint the combined code, run `run.mjs`, capture the URLs below; optionally move `DetailsDisclosure` into the kit.

# C7 LI: lesson intelligence (corrective round 7, R10-LI-AUTH)

Presentation and flow only. No rpc, write, calculation, permission, migration or edge function changed; `approve_lesson_report` and its arguments are untouched (one call, the same `buildApproval` arguments; the suite holds both). No new read: the approval's own query state (`isLoading`, `isError`, `refetch`) was already there. Nothing reaches a family before a teacher approves.

## What changed, per finding

- **Major 2 (an approved report pins a filled "Approve again" that replaces the teacher's corrections with the AI's draft)**:
  - `reportReadiness` (`src/lib/lessonWorkspace.ts`): an approved report with **nothing new** on the page (draft not rebuilt since the approval, not edited here, no refusal) is `approved`, and that comes **before** what is left to fix and the class list (the AI's draft asks again for the name suggestions decided at the approval; it must not turn the state into "2 to fix" with a way to Approve).
  - With nothing new, **nothing offers Approve**: the phone bar shows the state only ("Approved 1 Dec 2026, 21:00", no button), the strip offers nothing (as before on a desktop), Approve and share shows "Families see the version approved on <date>." and "Nothing here needs approving. To change what families see, edit the draft above and approve it again." with no button and no list of fixes, and `onApprove` refuses (`if (nothingNew || !approvalKnown) return;`) even if something called it.
  - The strip's sub-line for that state: "This page shows the AI's draft, not the approved version: families see that, with the corrections made when it was approved. Nothing here needs approving."
  - **Approve again comes back only with something new** (a rebuilt draft, the teacher's own edits this session, or a refused try of those). Then `approvalReplaces` decides what it does to families' version: `lost` when the page holds the AI's draft (reopened, or rebuilt since), `kept` when it was approved on this page from this draft. `ReportReadiness.replaces` carries the sentence:
    - lost: "Approving again replaces what families see now, and the corrections made to it are not in this draft."
    - kept: "Approving again replaces what families see now with this version."
  - Said in **the bar** (a line with a warning mark before the Approve button), **the strip** (its sub-line, also after a refused Approve again: "Families see the report approved on <date>, not this draft: approving again replaces it, and the corrections made to it are not in this draft." / "... This page holds the AI's draft with your changes: approving again replaces it, ..."), **Approve and share** (its note), and **the dialog**: when lost, the danger tone, title "Replace the report families see?", first lines "This replaces the report families see now, approved on <date>." and "The corrections made to that report are not in this draft, so families will no longer see them.", button "Replace what families see" ("Try again" after a refusal, as before). The dialog's words are fixed when it opens (`dialogFor`), so a successful approval does not rewrite them while it closes.
  - **The same loss by another road, closed too**: while the read of the approval (`lesson_reports`) is under way, or after it failed, the page treated the report as never approved: "Ready to approve", "No family sees any of it", and a plain first-time dialog. Now that read is a state of its own (`approval_loading`, `approval_failed`): never "Ready", no claim about what families see, every Approve disabled, and a failed read has "Read it again" (strip on a desktop, Approve and share) / "Try again" (bar). An approval already in hand wins over a failed refetch.
  - The header's green "Approved <date>" chip is neutral beside "Rebuilt" / "Changed" (R10 craft list).
  - **Needs backend (unchanged)**: loading the approved version back into the editor (`approve_lesson_report` does not write the teacher's version back). Once it does, the "lost" wording can go.
- **Minor 1 (tablet objectives cut to ~14 characters, columns at different heights)**: below `lg` the two fields take the whole row (`basis-full lg:basis-64`, `items-start`), as two-line fields (`Textarea rows={2}`), Met and Remove under them; at that width both labels ("Objective", "Objective in Vietnamese") fit on one line. Spoken names unchanged.
- **Minor 2 (refused bar with no way to the reason; "2 to fix: … 1 …")**: the refused bar says "Not approved yet: refused" (or "Not approved again: refused", with the replace line) with **"See why"** beside Try again (the page's jump to Approve and share, focus on its heading). The fix line is `fixBarWords`: "2 to fix · first: accept or delete 1 name suggestion"; one problem is the problem itself ("To fix: question 3 has no answer").
- **Minor 3 ("In progress" for a failed attempt waiting for the next run)**: the step carries `waiting: "retry"`, word "Will try again" (chip "Transcription: will try again"), a turning mark (RotateCw), and no "No progress figure" line. A queued step is `waiting: "queue"`, "Waiting" ("Transcription: waiting"), no progress line either. Running steps keep "In progress".
- **Minor 4 (a stop's consequences in warn; the Microphones notice talking about access)**: after a recording stopped on purpose, the upload and transcription steps are `quiet` (a Ban mark and "Will not happen" in quiet ink); a failure, a refusal or a class switched off keep warn. `noMonitorReportWhy` (lifecycle: stopped, did not finish, or the transcription step's own blocked sentence) is passed to `MonitorNotice` from Microphones (`MicHealth`), Who spoke (`ChildSpeaking`) and the regions' notice (`MonitorAbsent`): "No lesson monitor report is made for this lesson: the recording was stopped." with a dashed circle, no lock. A failed read is still said as one.
- **Minor 5 (pilot "Open report" does not open "Lesson report")**: the row's button ends "Read it here ›"; the link beside it and the one in the open report read "Open lesson report" (sr-only lesson name kept).
- **Minor 7 (three disclosure builds)**: one `DetailsDisclosure` in `src/components/shared/DetailsDisclosure.tsx` (new; neutral folder so admin does not import a lesson workspace part again). `ServerDetails` is now a one-line wrapper over it (its name and props kept for every caller, some not mine); Admin > Voices uses it for "Details for the developer" and "What these figures are" (`VoiceDisclosure` deleted); the pilot's "Where the audio goes" uses it. It belongs in `@/components/aurelia` (lead-only): moving it is a rename of the import.
- **Minor 8 ("Ready to approve" twice on the first phone screen; Approve two ways)**: "Go to Approve" is gone (ready, changed, a failed class list); "See why" keeps the jump. In the `ready` bar, "Ready to approve" is `sr-only` (still the bar's live region): the bar's one line is its Approve button. The heading a jump lands on draws the house's ring (`rounded-hec-sm` + `FOCUS`, added by `goToSection`), not the browser's default.
- **Process note**: `data-audio-privacy` is named a TEST HOOK in `ProcessingLifecycle.tsx`'s comment.

## Capturable states (task 4): every URL

Base: the preview server (`http://localhost:8094` in the lead's `aurelia-cont-shoot.sh`). Desktop `/?screen=<id>`; phone `/phone.html?w=390&h=844&q=screen%3D<id>`; tablet `/phone.html?w=768&h=1024&q=screen%3D<id>`; dark: add `&theme=dark` (inside `q` for the phone frame: `q=screen%3D<id>%26theme%3Ddark`). Every screen sets `<html data-preview-ready>` when done (about 1-2 s): use `--virtual-time-budget=6000` or more.

**How they render at first paint with no scroll.** No lift (R10: the lift could carry the page past its end and drag the sticky sidebar). A screen either needs no movement (a first screen, a dialog), or **folds** the draft's sections that come before what it shows (`display: none` on those sections via a `data-preview-fold` marker; the page itself is unchanged, nothing is scrolled, the sidebar is untouched), or names a **taller window** so the whole region is one screen. Fixtures: `preview/visual-ux/screens/c7li.ts`, registered in `screens/index.ts`.

| Screen | Window | What the first screen shows |
|---|---|---|
| `c7li-report-refused-approve` | 1280x900, 390x844 | after a refusal, draft folded: the strip ("Not approved yet: the last try was refused", See why) and Approve and share under it: the error, its Details, Try again |
| `c7li-report-approved-approve` | 1280x900 (light AND `&theme=dark`), 390x844 | reopened approved report, nothing new, folded to Approve and share: no Approve anywhere; "Nothing here needs approving" |
| `c7li-report-approved-asked-again` | 1280x900 | the same, the AI's draft asking again for a name suggestion: still Approved, no "to fix", no Approve |
| `c7li-report-replace-dialog` | 1280x900, 390x844 | reopened, the title edited, Approve again pressed: the danger dialog "Replace the report families see?" with the corrections line |
| `c7li-report-approval-failed` | 1280x900, 390x844 | the approval's read fails: never "Ready", no Approve, "Read it again" / "Try again" |
| `c7li-phone-first` | 390x844, 768x1024 | **the first phone screen**: the strip says "Ready to approve" once, no "Go to Approve", the bar's one line is Approve |
| `c7li-phone-first-approved` | 390x844 | first phone screen of the reopened approved report: the bar says "Approved <date>", no button |
| `c7li-phone-first-rebuilt` | 390x844 | rebuilt since the approval: the bar's replace line, then Approve again |
| `c7li-phone-refused` | 390x844, 768x1024 | first screen after a refusal: "Not approved yet: refused", See why, Try again |
| `c7li-phone-fix` | 390x844, 768x1024 | "2 to fix · first: accept or delete 1 name suggestion", Show me |
| `c7li-objectives` | 768x1024 | folded to Objectives: each objective's fields the whole row, labels on one line, Met and Remove under them |
| `c7li-record-jump` | **1280x2000** | the whole Recording region in one screen: player, who spoke, the transcript box, "What was recorded", the page's end, the sidebar to the bottom (no blank paper) |
| `c7li-processing-stopped` | **1280x1400** | stop mark, the steps after it in quiet ink, Microphones: "No lesson monitor report is made for this lesson: the recording was stopped." |
| `c7li-processing-retry` | 1280x900 | the office: "Transcription: will try again", a turning mark, no "No progress figure" line |
| `c7li-list` | 1280x900, 390x844 | /teacher/class-reports |
| `c7li-monitor` | 1280x900, 390x844 | the pilot reader: rows with "Read it here" and "Open lesson report" |
| `c7li-monitor-privacy` | 1280x900 | the same, "Where the audio goes" opened (the shared disclosure) |
| `c7li-voices` | 1280x900 (light AND `&theme=dark`), 390x844 | Admin > Voices |
| `c7li-voices-fail` | 1280x900 | the overview fails: "Details for the developer" opened (the shared disclosure) |

## Suites (run directly on the branch head)

`lesson-workspace` 707 pass, 0 fail (the Layout case passes on this base); `lesson-report-approval` 55; `voice-admin` 157; `lesson-monitor-voices-view` 28; `lesson-monitor-view` 48; `navigation-reachability` 115; `lesson-report-navigation` 4; `session-class-report` 73; `lesson-report-view` 22; `lesson-report-batch` 24; `recorded-lesson-state` 53; `node --test scripts/finance-reception-navigation.test.mjs` (bundles the preview, `c7li.ts` included) 2 pass. Parse check (`c10-parse-check.mjs`) clean on every changed .ts/.tsx.

Tests changed for an intended change (disclosed in the suite beside each): the queued chip reads "Transcription: waiting"; the refused short form "Not approved yet: refused"; the rebuilt and reopened sub-lines; "Go to Approve" is gone; `AT_ONCE` is used four times; the strip's Approve also waits for the approval's read; Voices' disclosures are the shared one. New cases: nothing new to approve (lib, page and the bar rendered per state), the replace words, the dialog, the approval's read, `fixBarWords`, waiting and quiet steps, `noMonitorReportWhy` and the notices, the pilot's labels, the shared disclosure rendered.

## Not done / not mine

- **Needs backend**: load the approved version back into the editor (then the "lost" wording can go).
- Not in my files, carried: `recordedLessonState.ts:152/164` print `abandon_reason` and the run reason raw (the recorder's; `abandonWords` / `runFailedWords` say them in words); `VoiceGroups.tsx` saving mark (the voice session's); R10 Major 1 and Minor 6 (sign-in, motion contract, public paths: lead / AUTH).
- The `PageHeader`'s Refresh alignment on Voices is the primitive's (lead-only).

## Needs the lead

1. Optional, kit: move `src/components/shared/DetailsDisclosure.tsx` into `@/components/aurelia` (export `DetailsDisclosure`, `DetailsText`), then change the three imports (`ServerDetails.tsx`, `VoiceObservatory.tsx`, `TeacherLessonReports.tsx`) and the two suite regexes that name the path (`lesson-workspace.test.mjs` "the one DetailsDisclosure", `voice-admin.test.mjs` "the one shared build").
2. No lead-only file needs a change for this round.
3. Type-check, lint, `run.mjs`, and the captures above.
