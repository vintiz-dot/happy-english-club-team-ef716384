Where I am / next step: DONE on `aurelia/c8-li` (cut from main `58633df9`). R11-LI-AUTH Major 1 (with the lead's addition: the guarded approval), Minors 1, 2, 3, 4 (except the talk-time sentence), 5 and 8 are fixed in my files; the states are capturable from the URL alone (`preview/visual-ux/screens/c8li.ts`). Suites run directly: all pass (list below). NOT run here: tsc, vite, eslint, bun, `run.mjs`, any preview server, any capture. Next for the lead: type-check and lint the combined code, run `run.mjs`, regenerate `preview/visual-ux/schema.generated.ts` once migration 20261202130000 is on the branch (`node preview/visual-ux/build-schema.mjs`), capture the URLs below with `--virtual-time-budget=15000`.

# C8 LI: lesson intelligence (corrective round 8, R11-LI-AUTH)

Presentation and flow, plus the one call change the lead asked for (the guarded approval). No migration, no edge function, no write other than the approval itself, no permission changed. Nothing reaches a family before a teacher approves.

## Major 1: a page opened before someone else approved

Can any path still approve over an approval the page did not just read? No:

1. **The read refreshes itself.** `useApprovedReport` (`src/hooks/useLessonReport.ts`) is `staleTime: 0, refetchOnWindowFocus: true` (TanStack 5 refetches on `visibilitychange`), plus a `window` `focus` listener for a window that regains focus without becoming visible (it joins a read under way: `cancelRefetch: false`). Only this query; `App.tsx`'s default (`refetchOnWindowFocus: false`) is unchanged. "Loading" is now `isPending` (a read paused offline is pending, not loading).
2. **Approve reads again BEFORE any dialog** (`onApprove`, `src/pages/TeacherLessonReportReview.tsx`): `useReadApprovalNow` cancels an older read, reads `lesson_reports` now (15 s cap, never the offline pause) and puts the answer in the cache, so the page and the dialog speak from the same answer. While it reads, Approve says "Checking…". The dialog is decided from that answer with the same `reportReadiness` inputs:
   - approved since by someone else and something new on the page: the **replace dialog**, danger tone, its first line naming who and when ("While this page was open, Thầy Phạm Văn Sơn approved this report on 1 Dec 2026, 21:00."), then "Approving replaces that version with this draft." and "Any corrections made to that report are not in this draft, so families will no longer see them.", button "Replace what families see", focus on Not yet;
   - approved since and nothing new here: **no dialog**; the page is "Approved for families on …", the strip says who approved it while the page was open, and is brought into view with focus (the pressed button has gone);
   - the read fails: **no dialog**; the page says "Could not check whether this report was approved" / "Approve waits until it can check; nothing was sent.", every Approve is withdrawn, and "Check again" (strip, Approve and share, bar) is the one way on;
   - no approval anywhere: the plain first-time dialog, after the read.
   Who: `approved_by` is now read with the approval; the name is a teacher's `full_name` (staff may read teachers), else the profile's (own only), else "another teacher of this class or an admin"; the signed-in account is "you … on another page or device".
3. **The dialog's own button reads once more** (`confirmApprove`) and stops, sending nothing, when the approval is no longer the one the dialog was opened from ("Nothing was sent: this report was approved somewhere else while this was open. Press Not yet to see who approved it and when, then decide.").
4. **The database refuses an out-of-date page** (the lead's addition): the approval goes through `approve_lesson_report_if_unchanged` (`sendApproval`, `src/lib/lessonReportApproval.ts`) with `p_expected_approved_at` = the `approved_at` that read just returned, exactly as PostgREST gave it (null when it saw none).
   - PGRST202 (migration not pasted): `approve_lesson_report` with the same arguments, nothing added: the old call shape.
   - 40001 / `APPROVAL_CHANGED`: never retried; the page reads the approval again (the strip names who and when) and the dialog says nothing was sent. It is not the "refused" state.
   - Any other error: the refusal as before, no fallback.
   - The page's own approval time comes from the guard's answer (or, without it, a read right after); `sameMoment` compares instants, so the jsonb and table spellings of one time match.
5. An approval made elsewhere also re-reads the workspace's own approval read (`useReadWorkspaceAgain`), so the header chip and Processing agree.

### The backend half, for the owner

The lead has written it as `supabase/migrations/20261202130000_lesson_report_approval_guard.sql` (on the lead's branch, not in this worktree): `approve_lesson_report_if_unchanged(... same arguments ..., p_expected_approved_at timestamptz DEFAULT NULL)`, raising 40001 "APPROVAL_CHANGED…" and writing nothing when the report's `approved_at` is no longer the expected one (null expected = "no approval yet"), else returning `approve_lesson_report`'s answer plus `approved_at`. The owner pastes it in the SQL editor; nothing else is needed: this frontend already sends the expected time, and falls back while it is missing. What it must keep (my side relies on it): compare under a row lock (`SELECT … FOR UPDATE` on the `lesson_reports` row, or the insert path when none exists) so two approvals at once cannot both pass; the same grants as `approve_lesson_report` (authenticated, service_role); the error message beginning `APPROVAL_CHANGED`. Once it is live, `approve_lesson_report` could be revoked from `authenticated` so no client skips the check (the fallback here would then stop working: drop it in the same change).

## The Minors

- **Minor 1 (the phone bar could not rise above the draft's top + 32 px)**: the bar is no longer inside the draft's `space-y-8` fieldset. It is the last child of a new block (`data-approval-scope`) that starts at the strip and ends after Approve and share, so its sticky box pins from the first phone screen in every state (approved, rebuilt, refused, fix) and still settles at the draft's end.
- **Minor 2 (the approved page's advice led into the loss)**: Approve and share, approved with nothing new: "Families see the version approved on <date>. To change it, you start again from the AI's draft: any corrections made when it was approved are not on this page." and "Nothing here needs approving."; "Download what families see" (the zip of every child's approved report) wherever the approved version would be lost. "Changed: approving replaces the approved report" for an edited reopened report ("…share the changes" stays for a version approved on this page). Every sentence says "any corrections" (the page cannot know there were some). Not done (needs backend): loading the approved version back into the editor.
- **Minor 3 ("Upload: Will not happen" beside "21 min of audio were saved")**: a recording that stopped or failed after saving audio: "Upload — Stopped with the recording (or Ended with the recording) — 21 min reached the server; nothing more is uploaded." "Will not happen" stays for a stop with nothing saved.
- **Minor 4**:
  - the approval failure: short title, a sub-line saying what is safe, one verb ("check"; the header chip reads "Approval for families: could not be checked"), one retry name, "Check again", everywhere; Approve and share says it once in its note, with no paragraph of its own;
  - the dialog: one `max-w-prose` measure, and no date breaks (`Dated`: strip, bar, notes, dialog);
  - "Show me the first" is desktop-only (the bar's "Show me" below `lg`);
  - "this draft" once per line ("Families see the version approved on … Approving again replaces it with this draft, which does not have any corrections made then.").
  - **Not done**: the talk-time sentence worded two ways (`lessonMonitor.ts:65` / `LessonRecord.tsx:175`); not in this round's list.
- **Minor 5 (pilot rows)**: the row's button takes the whole row, so "Read it here ›" is at one right edge on every row; "Open lesson report" is on its own line under the row's words, with an icon arrow (no text "→").
- **Minor 8**: Voices' failed page has one retry (the header's Refresh is gone while the read has failed); sign-in's access card body is `text-pretty` (no "password." alone).

## Capturable states (every URL)

Base: the preview server (`http://localhost:8094` in the lead's `aurelia-cont-shoot.sh`). Desktop `/?screen=<id>`; phone `/phone.html?w=390&h=844&q=screen%3D<id>`; tablet `/phone.html?w=768&h=1024&q=screen%3D<id>`; dark: `&theme=dark` (inside `q` for the frame). Every screen sets `<html data-preview-ready>`; these plans are longer than C7's: use `--virtual-time-budget=15000`. Check each image against its line before handing it over.

| Screen | Window | What the first screen shows |
|---|---|---|
| `c8li-report-refused-approve` | 1280x900, 390x844 | after a refused Approve, the draft folded: the strip, then Approve and share with the error, its Details and the one Try again (the bar under it at 390) |
| `c8li-phone-first-approved` | 390x844, 768x1024 | reopened approved report: the bar's words "Approved 1 Dec 2026, 21:00" on the first screen |
| `c8li-phone-first-rebuilt` | 390x844, 768x1024 | rebuilt since the approval: the bar's replace line and Approve again on the first screen |
| `c8li-phone-refused` | 390x844, 768x1024 | "Not approved yet: refused", See why, Try again |
| `c8li-phone-fix` | 390x844, 768x1024 | "2 to fix · first: …", the bar's Show me; no "Show me the first" in the strip |
| `c8li-stale-replace` | 1280x900, 390x844 | **stale**: title edited, approved meanwhile by Thầy Phạm Văn Sơn, Approve pressed: the replace dialog naming who and when |
| `c8li-stale-approved` | 1280x900, 390x844 | **stale**: nothing edited, approved meanwhile, Approve pressed: no dialog, "Approved for families on …" and "While this page was open, … approved this report on …"; no Approve |
| `c8li-stale-check-failed` | 1280x900, 390x844 | the check before Approve fails: "Could not check whether this report was approved", Check again, no Approve |
| `c8li-stale-check-failed-approve` | 1280x900 | the same, folded to Approve and share: its note and its one Check again |
| `c8li-stale-dialog-stopped` | 1280x900 | the plain dialog open, approved meanwhile, its button pressed: "It did not work. Nothing was sent: …", the strip behind naming who |
| `c8li-stale-db-refused` | 1280x900 | the database's APPROVAL_CHANGED, then the page's re-read: the same words. Only after `build-schema.mjs` has read migration 20261202130000 (before, the fake answers PGRST202 and the approval falls back and goes through) |
| `c8li-record-what` | **1280x2000** | the Recording region folded to "What was recorded", which runs to the page's end |
| `c8li-processing-stopped` | 1280x1400 | stopped after 21 min: "Upload: Stopped with the recording — 21 min reached the server" |
| `c8li-list` | 390x844, 1280x900 | /teacher/class-reports |
| `c8li-monitor` | 390x844, 1280x900 | the pilot reader: "Read it here" at one right edge, "Open lesson report" on its own line |
| `c8li-voices` | 390x844, 1280x900 (light and dark) | Admin > Voices |
| `c8li-voices-fail` | 1280x900, 390x844 | the read fails: one retry (the error's), no Refresh in the header |
| `signin` (existing auth screen) | 390x844 | the access card: no word alone on its last line |

## Suites (run directly on the branch head)

`lesson-workspace` (new: the C8 cases and the stale approval RENDERED on the real page in jsdom: approved meanwhile with nothing new, the replace dialog naming who, the dialog's own re-check, the exact approval time sent, a failed check, the plain dialog, the database's APPROVAL_CHANGED), `lesson-report-approval` (new: each branch of `sendApproval`: guarded, PGRST202 fallback with the old arguments, APPROVAL_CHANGED never retried, another refusal), `voice-admin`, `lesson-monitor-voices-view`, `lesson-monitor-view`, `navigation-reachability`, `signup-form`, `preload-sign-in`, `lesson-report-navigation` (its hook stubs extended), `session-class-report`, `lesson-report-view`, `lesson-report-batch`, `recorded-lesson-state`, and `node --test scripts/finance-reception-navigation.test.mjs` (bundles the preview, `c8li.ts` included). Counts are in the final message. Parse check clean on every changed .ts/.tsx.

Tests changed for an intended change (each disclosed beside it in the suite): the replace words ("any corrections", version/draft), the approval-failed words and "Check again", the stopped upload with audio saved, `isPending`, the strip's `notice`, `Dated` in the bar, five `AT_ONCE`, the approval sent with its expected time. `lesson-workspace.test.mjs`'s `read2` now reads CRLF checkouts as LF (a Windows worktree with autocrlf rewrote these files as CRLF after a partial commit).

## Not done / not mine

- Needs backend: load the approved version back into the editor (then the "lost" wording and the Download offer can go).
- The talk-time sentence (R11 Minor 4, last bullet), Minor 6 (motion contract, `UnderlineTabs`: lead / kit), Minor 7 (CSP suite: lead).
- `DetailsDisclosure` into `@/components/aurelia` (C7's ask, the lead's).

## Needs the lead

1. No lead-only file needs a change. `src/App.tsx` is untouched (the refetch is on this query only).
2. `preview/visual-ux/screens/index.ts` gains one import and one spread line (`C8LI_SCREENS`), as every round's screens did.
3. After merging migration 20261202130000: `node preview/visual-ux/build-schema.mjs` so the fake knows `approve_lesson_report_if_unchanged` (c1li answers it; `&guard=changed` refuses).
4. Type-check, lint, `run.mjs`, the captures above.
