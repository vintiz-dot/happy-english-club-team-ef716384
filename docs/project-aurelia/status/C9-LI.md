Where I am / next step: DONE on `aurelia/c9-li` (cut from main `ac9a0740`). R12-LI-AUTH Minors 2, 3, 4, 5, 6, 7, 8 fixed (the lead's items 1-7), Minor 1's PT409 case added, most of Minor 9 and the date half of Minor 10 fixed; every state is capturable from the URL alone (`preview/visual-ux/screens/c9li.ts`, lines below). Suites run directly: all pass (list at the end). NOT run here: tsc, vite, eslint, bun, `run.mjs`, any preview server, any capture. Next for the lead: type-check and lint the combined code, run `run.mjs`, take the captures below (each line says what the image must show; check it before handing it over).

# C9 LI: lesson intelligence (corrective round 9, R12-LI-AUTH)

Presentation and flow only: no rpc, write, calculation, permission, migration or edge function changed. Nothing reaches a family before a teacher approves. The approval call, its arguments and the expected time it sends are unchanged.

## Can any path approve over an approval the page did not just read? (self-review of `ac9a0740..HEAD`)

No new path. `approve.mutateAsync` is still called in one place (`confirmApprove`), after a read made in that same press, compared with the approval the dialog was opened from (now `sameMoment`, an instant compare, instead of `!==` on two strings from the same table), and it sends that read's `approved_at` exactly as PostgREST gave it to the guarded function. What changed around it only removes ways to approve:
- When the approval moved, the dialog now closes instead of staying open (nothing is sent either way); the next Approve reads again and opens the dialog that fits.
- A refusal no longer stands over a newer approval (Minor 8): an unedited draft then reads "approved", where `onApprove` refuses before anything else.
- If the approval disappeared altogether while the dialog was open (none newer), the dialog stays and says so (`approvalGoneInDialog`), and sends nothing.

## The fixes

1. **Minor 2: after "approved somewhere else" the dialog closes.** Its own re-read finding a newer approval, or the database's `APPROVAL_CHANGED` (40001 or PT409), now RESOLVES the dialog's handler (the shared `ConfirmDestructiveDialog` closes as on success; it is not changed). `stopForApproval` puts the newer approval in the page's notice from the read itself (never a silent close), and once the dialog has left the page (`afterDialogClosed`: no `[role="alertdialog"]` left, at most ~60 frames) brings the strip into view with focus. The strip then says "While this page was open, Thầy Phạm Văn Sơn approved this report on 2 Dec 2026, 09:38. Nothing was sent." When the database refused but the newer approval cannot be read (a failed read, or one that still shows the old approval), the page says it could not check, nothing was sent, with Check again.
2. **Minor 3: the header chip follows a failed check.** `LessonLifecycleChip` takes `approvalUnchecked` (the page's own: `(canEdit && checkFailed) || (approvalRead === "failed" && !approvedAtNow)`, the same condition as the strip's "Could not check…"); `lifecycleChip` (pure, `lessonWorkspace.ts`) then draws "Approval for families: could not be checked" where the chip would have said "not yet", keeping the lifecycle's order (a failure or a stop still comes first; an approval the workspace read stays as read).
3. **Minor 4: one "See why" on the refused phone screen.** The strip's refused action (its Try again and See why) is `hidden lg:flex`; below `lg` the bar's See why and Try again are the one way on.
4. **Minor 5: the rebuilt title and one loss sentence.** Rebuilt (always the lost case) reads "Rebuilt: approving replaces the approved report" (a TA keeps "…not shared with families yet"). The loss is ONE exported sentence, `LOSS_WORDS` = "This draft does not have any corrections made to the approved version.", used by the strip (rebuilt, edited, refused-again), the bar and Approve and share (`REPLACE_WORDS.lost` = "Approving again replaces what families see now. " + it), the dialog, and Approve and share's approved note. The approved strip no longer carries a second wording ("…which has any corrections made when it was approved" read as a question, Minor 9): "This page shows the AI's draft, not the version families see. Nothing here needs approving." A suite case holds that every line about corrections is `LOSS_WORDS` word for word and that no other wording is left in the code.
5. **Minor 6: Approve again on the first screen of a 375 x 667 phone.** Three parts, by the reviewer's arithmetic (strip top ≈ 553 at 390 x 844; bar 164 px):
   - the bar has no top margin (`!mt-0`), so its sticky box can rise to the strip's top; Approve and share keeps its own bottom space below `lg` (`max-lg:pb-8`);
   - under 740 px tall the bar's replace line is one short line, "Approving again replaces what families see" (`REPLACE_SHORT`; the full sentence stays in the strip on the same screen and in the dialog): the rebuilt bar ≈ 121 px;
   - the header's Rebuild and the download share one row on a phone: one shorter name ("Download what families see", Minor 9) and no leading icons below `sm` (the busy hourglass stays). That lifts the strip ≈ 52 px, to ≈ 501: rebuilt 501 + 121 = 622, refused-again 501 + 145 = 646, both under 667. Computed, not captured: the 375 x 667 lines below are what proves it.
6. **Minor 7: a background approval is spoken on a desktop.** The strip holds a polite live region (`role="status"`, `aria-live="polite"`, `data-meanwhile-live`) that is always in the page and empty until the notice appears (a region inserted with its words is often not spoken); only the notice is in it, at every width, so it is said once. It takes no space when empty (`!mt-0`, the notice carries its 8 px).
7. **Minor 8: a refusal ends with a newer approval.** `approveFailure` keeps the approval time it was sent against; `refusedFor(at)` holds it only while that is still the approval read. The strip, the bar, Approve and share's error, the dialog's "Try again" label and `onApprove`'s fresh decision (`refused: refusedFor(freshAt)`) all read it, so a refusal followed by an approval elsewhere switches to the stale state: unedited, "Approved for families on …" with who and when, no Try again, no error; edited, the replace dialog naming who.
8. **Minor 1 (the lead's):** `isApprovalChanged` reads the message, so PT409 (20261202160000) and 40001 are one refusal; cases added (`lesson-report-approval`: PT409 thrown as it came, never retried; PT409 without the words is not it), and the rendered case E now refuses with PT409.
9. **Minor 9, done:** the dialog line "Each family sees the class part and their child's part." (`FAMILY_PARTS`, one line); the stopped upload is "Done" with "21 min reached the server before the recorder was stopped; nothing more is uploaded." (failed: "…before the recording ended…"); the approved bar says "Approved for families" without the date; one download name; the bar's stale comment. **Not done:** the talk-time sentence worded two ways (`lessonMonitor.ts` `WORDING.talkRange` against `LessonRecord.tsx`) and the playhead sentence (`SpeakerStrip.tsx`), carried since R5 and outside this round's list.
10. **Minor 10:** the pilot row keeps its date whole (`whitespace-nowrap` on the date). **Not done:** the two arrow forms: the kit's `TextLink arrow` is lead-only (see below).

## Captures (item 8): exact lines for the shoot script

Base `http://localhost:8094`. Desktop and 768: `/?screen=<id>` in a window of that size; below 500 px: `/phone.html?w=<w>&h=<h>&q=screen%3D<id>`. Dark: `&theme=dark` (inside `q` for the frame). Every c9li plan sets `<html data-preview-ready>`; use `--virtual-time-budget=15000` or more (the shoot script's 30000 is fine). Lines in the format of `r12-shots.txt` (give the height: a bare `768` came out 768 x 900 twice):

```
li c9-refused-approve-1280 1280 screen=c9li-refused-approve
li c9-refused-approve-390 390 screen=c9li-refused-approve
li c9-stale-replace-390 390 screen=c9li-stale-replace
li c9-stale-approved-390 390 screen=c9li-stale-approved
li c9-stale-check-failed-390 390 screen=c9li-stale-check-failed
li c9-stale-check-failed-1280 1280 screen=c9li-stale-check-failed
li c9-stale-check-failed-approve-1280 1280 screen=c9li-stale-check-failed-approve
li c9-stale-stopped-1280 1280 screen=c9li-stale-stopped
li c9-stale-stopped-390 390 screen=c9li-stale-stopped
li c9-stale-db-refused-1280 1280 screen=c9li-stale-db-refused
li c9-refused-then-approved-1280 1280 screen=c9li-refused-then-approved
li c9-phone-rebuilt-375x667 375x667 screen=c9li-phone-rebuilt
li c9-phone-refused-again-375x667 375x667 screen=c9li-phone-refused-again
li c9-phone-refused-375x667 375x667 screen=c9li-phone-refused
li c9-phone-refused-390 390 screen=c9li-phone-refused
li c9-phone-approved-768x1024 768x1024 screen=c9li-phone-approved
li c9-phone-rebuilt-768x1024 768x1024 screen=c9li-phone-rebuilt
li c9-phone-refused-768x1024 768x1024 screen=c9li-phone-refused
li c9-phone-fix-768x1024 768x1024 screen=c9li-phone-fix
li c9-list-1280 1280 screen=c9li-list
li c9-monitor-1280 1280 screen=c9li-monitor
li c9-voices-1280 1280 screen=c9li-voices
li c9-stale-approved-dark-1280 1280 screen=c9li-stale-approved&theme=dark
li c9-voices-dark-1280 1280 screen=c9li-voices&theme=dark
```

What each must show (check it before handing it over):
- `c9-refused-approve-*`: the strip "Not approved yet: the last try was refused", then directly Approve and share: "The report was not approved", its Details, the one Try again (at 390 the bar under it). NOT "Built from" or "The lesson": if those show, the fold did not hold.
- `c9-stale-*-390`: replace (the dialog naming Thầy Phạm Văn Sơn, then the loss sentence), approved (no dialog; "Approved for families on …" and who), check failed (the strip's failure, Check again in the bar, and the header chip "Approval for families: could not be checked").
- `c9-stale-check-failed-1280`: the header chip says "could not be checked", never "not yet".
- `c9-stale-check-failed-approve-1280`: folded to Approve and share: its note and its one Check again.
- `c9-stale-stopped-*` and `c9-stale-db-refused-1280`: NO dialog; the strip "While this page was open, Thầy Phạm Văn Sơn approved this report on … Nothing was sent."
- `c9-refused-then-approved-1280`: "Approved for families on …" with who and when; no Try again, no "The report was not approved".
- `c9-phone-rebuilt-375x667` / `-refused-again-375x667`: the header's Rebuild and "Download what families see" on ONE row; the bar pinned with the short line "Approving again replaces what families see" and Approve again / Try again wholly on the first screen.
- `c9-phone-refused-*`: ONE "See why" (the bar's), Try again.
- `768x1024`: the bar pinned on the first screen in each state, with the full replace sentence (the screen is taller than 740).
- one dark frame: `c9-stale-approved-dark-1280` (and Voices dark).

Why the refused fold failed five times: c8li's plan waited for the dialog to leave the page (`{ gone }`) before folding. A dialog whose exit animation never reports its end in headless Chrome stays in the page, invisible, so that wait never ended and the fold never ran (the image looked "right" except for the fold). c9li waits a pause instead, hides a closed dialog left behind, and keeps re-applying a fold on every change to the page (MutationObserver) until the screenshot.

## Lark "Stopped" step (another session's `8c9f1101`): R12 Minor 11, for the lead to pass on

Not mine (the Lark branch of `lessonWorkspace.ts` and `useLessonWorkspace.ts`); untouched. Three findings, from code:
1. **It freezes on an open page.** "Stopped" is judged against `readAt: Date.now()` taken when the workspace was read (`useLessonWorkspace.ts`, the Lark block), and that query has no refetch interval (the app does not refetch on focus), so a Processing tab read 9 minutes after the last part keeps "In progress … Keep 'Add Lark mics' open" for as long as it stays open. Fix: `refetchInterval: 60_000` while any track is importing.
2. **A third date format in one panel:** "23:30 on 1 Dec" (`hanoiTimeOnDay`, with its own month table) beside the page's "1 Dec 2026, 21:00" (`hanoiDateTime`). Fix: use `hanoiDateTime`.
3. **"To carry on, sign in as the person who started it"** (`larkCarryOn`) tells an admin or a co-teacher to use someone else's account. Fix: "The person who started it can carry on: Record & transcripts > Recorded in class, …".

## Lead-only lines and other owners

- No lead-only file was edited. For the lead: the kit's `TextLink arrow` is a text glyph while the pilot row's "Open lesson report" uses an icon arrow (R12 Minor 10, `src/components/aurelia/TextLink.tsx`): one form app-wide is the lead's call.
- `preview/visual-ux/screens/index.ts`: one import and one spread line (`C9LI_SCREENS`), as every round's; on a merge keep every round's lines.
- The c8li plans that wait for the old words now stall (the screenshot still renders the state): `c8li-phone-first-rebuilt` (its title changed), `c8li-stale-dialog-stopped` and `c8li-stale-db-refused` (the dialog now closes). Capture the c9li ids instead.
- `preview/visual-ux/screens/c1li.ts`'s fake still refuses with 40001; the page reads PT409 the same (rendered case E refuses with PT409).
- Carried, others': `DetailsDisclosure` into the kit, `PageHeader`'s Refresh alignment and the sidebar label (Voices craft), `MOTION_SYSTEM.md` §6, the CSP suite, press compression (`button.tsx`).

## Suites (run directly on the branch head)

`lesson-workspace` 801 passed (new: rendered cases for the dialog closing with the strip naming who and focused, the database's PT409 refusal closing it, an unreadable newer approval saying "could not check", a refusal ended by an approval read in the background and by Approve's own check, the chip told and untold, the live region; pure cases for `lifecycleChip`, `LOSS_WORDS` as the one wording, the bar's short line and `!mt-0`), `lesson-report-approval` 71, `voice-admin` 157, `lesson-monitor-voices-view` 28, `lesson-monitor-view` 48, `navigation-reachability` 115, `signup-form` 43, `preload-sign-in` 34, `money-write-paths` 20, `lesson-report-navigation` 4, `session-class-report` 73, `lesson-report-view` 22, `lesson-report-batch` 24, `recorded-lesson-state` 53, and `node --test scripts/finance-reception-navigation.test.mjs` 2 (bundles the preview, c9li.ts included). Not run: `lesson-reports.test.mjs` (in-process Postgres; it needs `run.mjs`'s migration arguments) — only a doc comment changed in `lessonReportApproval.ts`, which it transpiles. Parse check clean on every changed .ts/.tsx.

Tests changed for an intended change (each disclosed beside it in the suite): the dialog closing instead of "It did not work." (B, E), the rebuilt title, the loss sentence, "their child's part", the approved bar without its date, the upload's "Done", the strip's notice prop (`stripNotice`), "See why" desktop-only, `refusedNow`, the expected-time and stop regexes.
