Where I am / next step: DONE on `aurelia/c10-li` (cut from main `d038e267`). R13-LI-AUTH: workspace Minors 2, 3, 4, 5 and the two sentences carried since R5 (talk time, playhead); list Minor 7 (the pen, the row's line, the download's name); the reset arrow (Minor 9); the error page's Lark branch (Minor 8); sections G/G2 fail instead of skipping (Minor 1, suite half). Every changed state has a shot line below. Suites run directly: all pass (list at the end). NOT run here: tsc, vite, eslint, bun, `run.mjs`, `lesson-reports.test.mjs` (needs run.mjs's migration arguments), any preview server, any capture. Next for the lead: type-check the combined code, run `run.mjs`, take the captures below (each says what the image must show), add the PREVIEW_SCREENS.md row and the shoot-regex line (both below).

# C10 LI: lesson intelligence and sign-in (corrective round 10, R13-LI-AUTH)

Presentation and flow only: no rpc, write, calculation, permission, migration or edge function changed. Nothing reaches a family before a teacher approves. The approval call, its arguments, the expected time it sends and the reads before it are unchanged.

## Can any path approve over an approval the page did not just read? (self-review of `d038e267..HEAD`)

No, and no new path. `approve.mutateAsync` is still called in one place (`confirmApprove`), after a read made in that same press, compared with `sameMoment` to the approval the dialog was opened from, and it sends that read's `approved_at` exactly as PostgREST gave it to the guarded function. What changed around it is only WHEN the strip's words appear:
- `meanwhile` (who and when) is still set synchronously, the moment an approval made elsewhere is read (`learnMeanwhile` calls `setMeanwhile` at once); only its new `name` field is filled in later. `onApprove`'s `elsewhere` reads `meanwhile.at` / `.by` as before, so the dialog it opens is decided exactly as in C9.
- `stopping` only hides the strip's notice while a stopped dialog leaves; nothing reads it to decide an approval.
- The bar's replace line, the failed-check words and the notice's time are words; `reportReadiness`'s kinds (which decide whether Approve is offered) are unchanged, and every new pure case asserts the kind stays `approval_failed` / `approved` / `changed` as before.

## The fixes

1. **Minor 2: the approval's time once in the strip.** `meanwhileNotice` (pure, `lessonWorkspace.ts`) says the notice without its time when the strip's own title or sub-line already holds that instant ("While this page was open, Thầy Phạm Văn Sơn approved this report. Nothing was sent."); the dialog keeps its time (its first fact). The header's "Approved 2 Dec 2026, 12:04" chip is unchanged (the reviewer's fix; R12 Minor 9 accepted chip + strip), so a stale screen now says the time twice, not three times, and once inside the strip.
2. **Minor 3: a failed check names the approval on record.** `uncheckedWords(approvedAt)`: with an approval, the strip says "Could not check whether it was approved again since 1 Dec 2026, 21:00", the bar "Could not check for a newer approval", Approve and share "Approve waits until it can check whether it was approved again since 1 Dec 2026, 21:00." With none, the words are as before (so c9li's check-failed plans still find their text).
3. **Minor 4: the notice is said once, whole.** The live region is `aria-atomic="true"`. The notice appears only once the approver's name read has settled (`readApproverName`, its 4 s cap, then "another teacher of this class or an admin"); `useApproverName` is no longer used by the page. After a stop, it waits for the dialog to leave and appears with "Nothing was sent." in the same change (`stopping`); the strip still takes focus as soon as the dialog has gone.
4. **Minor 5: the bar's short line at every height.** "Approving again replaces what families see" always; the 740 px query and the second sentence are gone. The strip (sub-line) and Approve and share's note keep the whole loss sentence; the dialog says it before anything is sent.
5. **Carried since R5:** the talk-time range is one sentence from one function, `WORDING.talkRange` = "You: about 52-62 % of speaking time; others: about 38-48 %" (R11's wording), used by Who spoke, the pilot reader and now What was recorded (`LessonRecord.tsx`, was "Teacher about …"). The playhead's absence is one sentence: "No playhead until the recording plays or is cued."
6. **Minor 7 (list and pilot):** "Draft ready to review" wears `PenLine`, not brass's rosette; the list's description says "download what families see: every child's report in one zip"; the pilot row's button is `items-start` (py-2 keeps a one-line row as it was) with "Read it here" `pt-0.5`, so it sits on the title's line in a linked and an unlinked row alike.
7. **Minor 9 (reset):** the expired card's link draws `ArrowRight` (h-4 w-4), the kit's arrow, not the text "→".
8. **Minor 8 (system screens; the shared error page, `ErrorBoundary.tsx` + `copy/shell.ts`, not the Lark files):** one instruction under the one filled button. While a Lark import runs: Try again is filled ("Try again first: it leaves the upload running"), Reload is outlined and says what it costs ("Reload (pauses the Lark upload)"), and the words say the reload pauses it, it carries on afterwards, and the browser may ask to allow or choose the files again (words.ts's `needs_permission` / `needs_files`). After an update the update's sentence stays first ("Reload to open it.") and the filled button is Reload. While a lesson records: "Reloading resumes the recording by itself after a few seconds." under the filled "Reload (the recording resumes)". No sentence says "press Back" any more; Back is drawn, as before, only where there is an in-app page to go back to (a fresh tab or the outer boundary has none: Back there would leave the app or do nothing). New pairs `error.larkImportChunk`, `error.reloadLark` (VI drafts).
9. **Minor 1 (suite half):** `lesson-reports.test.mjs` now FAILS ("G/G2: the approval guard's two migrations are given …") when either migration is missing from its arguments, instead of skipping G and G2 in silence. Parse-checked and `node --check`ed; NOT run (it needs run.mjs's migration arguments; run.mjs's entry passes both files).

## Not done, and why

- "Not approved again: refused" → "Approving again was refused" (Minor 9): not changed; `c9li-phone-refused-again`'s plan waits for the old title and would stall NOT READY. One word change plus that plan's `waitText` (c9li.ts, C9's file) if the lead wants it.
- The mark as an inline vector (system screens' and sign-in's craft): needs the logo's vector artwork; only the PNG exists.
- `DetailsDisclosure` into the kit, `voiceGroupsFrame.ts`, the whole-draft `structuredClone` per keystroke: not in this round's list (kit is lead-only; VoiceGroups is another owner's).
- The PGRST202 fallback in `sendApproval`: drop it only after the owner's paste of `20261202160000` (an rpc-path change, not presentation).

## Captures (item 5): exact shot lines for `c14-shoot.mjs`

Base `http://localhost:8094`. The `c9li`, `c8li`, `c7li` ids are "planned" for c14 (it waits for `data-preview-ready`). The new `c10li-*` ids also set `data-preview-ready` (and `data-preview-error` with the failed step), but c14's pattern `\bc[6-9](li|adm)-` does not match `c10li-`: either widen it to `/\bc(?:[6-9]|1\d)(li|adm)-|c9adm-/` or keep the `wait=` token on those lines (the `1` before it is the zoom).

```
li c10-stale-approved-390 390x844 screen=c9li-stale-approved
li c10-stale-approved-1280 1280 screen=c9li-stale-approved
li c10-stale-approved-dark-1280 1280 screen=c9li-stale-approved&theme=dark
li c10-stale-stopped-1280 1280 screen=c9li-stale-stopped
li c10-stale-stopped-390 390x844 screen=c9li-stale-stopped
li c10-stale-db-refused-1280 1280 screen=c9li-stale-db-refused
li c10-refused-then-approved-1280 1280 screen=c9li-refused-then-approved
li c10-phone-rebuilt-768x1024 768x1024 screen=c9li-phone-rebuilt
li c10-phone-refused-again-768x1024 768x1024 screen=c9li-phone-refused-again
li c10-phone-rebuilt-390 390x844 screen=c9li-phone-rebuilt
li c10-phone-rebuilt-375x667 375x667 screen=c9li-phone-rebuilt
li c10-check-failed-rebuilt-1280 1280 screen=c10li-check-failed-rebuilt 1 wait=12000
li c10-check-failed-rebuilt-390 390x844 screen=c10li-check-failed-rebuilt 1 wait=12000
li c10-check-failed-rebuilt-approve-1280 1280 screen=c10li-check-failed-rebuilt-approve 1 wait=12000
li c10-record-jump-1280x2000 1280x2000 screen=c7li-record-jump
li c10-record-what-1280x2000 1280x2000 screen=c8li-record-what
li c10-list-1280 1280 screen=c9li-list
li c10-list-390 390x844 screen=c9li-list
li c10-monitor-1280 1280 screen=c9li-monitor
li c10-monitor-390 390x844 screen=c9li-monitor
auth c10-reset-expired-390 390x844 screen=auth-reset&recovery=0&error=access_denied&error_code=otp_expired
auth c10-reset-expired-1280 1280 screen=auth-reset&recovery=0&error=access_denied&error_code=otp_expired
sys c10-loader-390 390x844 screen=c10li-sys-loader 1 wait=9000
sys c10-loader-1280 1280 screen=c10li-sys-loader 1 wait=9000
sys c10-loader-dark-390 390x844 screen=c10li-sys-loader&theme=dark 1 wait=9000
sys c10-loader-dark-1280 1280 screen=c10li-sys-loader&theme=dark 1 wait=9000
sys c10-offline-390 390x844 screen=c10li-sys-offline 1 wait=9000
sys c10-offline-1280 1280 screen=c10li-sys-offline 1 wait=9000
sys c10-offline-dark-390 390x844 screen=c10li-sys-offline&theme=dark 1 wait=9000
sys c10-offline-dark-1280 1280 screen=c10li-sys-offline&theme=dark 1 wait=9000
sys c10-error-390 390x844 screen=c10li-sys-error 1 wait=9000
sys c10-error-1280 1280 screen=c10li-sys-error 1 wait=9000
sys c10-error-dark-390 390x844 screen=c10li-sys-error&theme=dark 1 wait=9000
sys c10-error-dark-1280 1280 screen=c10li-sys-error&theme=dark 1 wait=9000
sys c10-error-back-390 390x844 screen=c10li-sys-error&back=1 1 wait=9000
sys c10-error-update-390 390x844 screen=c10li-sys-error-update 1 wait=9000
sys c10-error-lark-390 390x844 screen=c10li-sys-error-lark 1 wait=9000
sys c10-error-lark-1280 1280 screen=c10li-sys-error-lark 1 wait=9000
sys c10-error-lark-back-1280 1280 screen=c10li-sys-error-lark&back=1 1 wait=9000
sys c10-error-lark-dark-1280 1280 screen=c10li-sys-error-lark&theme=dark 1 wait=9000
sys c10-error-lark-update-390 390x844 screen=c10li-sys-error-lark-update 1 wait=9000
sys c10-error-recording-390 390x844 screen=c10li-sys-error-recording 1 wait=9000
```

What each must show (check it before handing it over):
- `c10-stale-approved-*`: the strip "Approved for families on <time>", then "While this page was open, Thầy Phạm Văn Sơn approved this report." with NO time in that sentence; the time once in the strip (and in the header chip).
- `c10-stale-stopped-*`, `c10-stale-db-refused-1280`: no dialog; the notice "…Thầy Phạm Văn Sơn approved this report. Nothing was sent." without a time; the sub-line "Families see the version approved on <time>. This draft does not have …".
- `c10-refused-then-approved-1280`: approved, the notice without a time, no Try again, no error.
- `c10-phone-*-768x1024`, `-390`, `-375x667`: the bar's ONE short line "Approving again replaces what families see" (never "…This draft does not have any corrections…" in the bar), Approve again / Try again; at 768 the strip above still carries the loss sentence.
- `c10-check-failed-rebuilt-*`: the strip in red "Could not check whether it was approved again since <yesterday>, 21:00" (never "whether this report was approved"), Check again; the header's "Approved <yesterday>, 21:00" beside it agrees. `-approve`: folded to Approve and share, its note "Approve waits until it can check whether it was approved again since …".
- `c10-record-jump-1280x2000`: "No playhead until the recording plays or is cued." (one sentence) and "You: about 52-62 % of speaking time; others: about 38-48 %."; `c10-record-what-1280x2000`: What was recorded's monitor line in that same sentence.
- `c10-list-*`: "Draft ready to review" with a pen icon, not a rosette; the 1280 description ends "download what families see: every child's report in one zip."
- `c10-monitor-*`: "Read it here" on the title's line in the linked row and the unlinked one.
- `c10-reset-expired-*`: the claim link ends with the icon arrow, not "→".
- `c10-loader-*`, `c10-offline-*`, `c10-error-*` (light and dark, 390 and 1280): the screens as the app draws them; the plain error has ONE filled button, "Reload this page", then Try again and Go to my home page; `-back-` adds Back.
- `c10-error-lark-*`: ONE filled button "Try again" first, outlined "Reload (pauses the Lark upload)", no home link, no "press Back" anywhere; `-back-` adds Back. `-lark-update-`: "Reload to open it." first, then the Lark sentence, ONE filled "Reload (pauses the Lark upload)", no Try again. `-recording-`: "…Reloading resumes the recording by itself after a few seconds." under ONE filled "Reload (the recording resumes)", no "press Back".

## Lead-only lines and other owners

- No lead-only file was edited. `preview/visual-ux/screens/index.ts`: one import and one spread line (`C10LI_SCREENS`), as every round's; on a merge keep every round's lines.
- For `docs/project-aurelia/PREVIEW_SCREENS.md` (the lead's ledger), a row: `c10li-*` (C10 LI) | teacher; none for `c10li-sys-*` | `/teacher/lesson-report/<id>`; the system screens over `/feedback` | `&back=1` (error screens: Back drawn), `&theme=dark` | `TeacherLessonReportReview.tsx`, `ReportReadiness.tsx`, `lessonWorkspace.ts`, `ErrorBoundary.tsx`, `AppLoader.tsx`, `OfflineFallback.tsx` | A failed check over an approval on record; the loader, offline and error screens (plain, after an update, during a Lark upload or a recording). Lists: `status/C10-LI.md`.
- `c14-shoot.mjs`: widen the planned pattern to c10 (above), or keep the `wait=` tokens.
- R13 Minor 6 (`SectionTabs.tsx`: observe the `ul`, `document.fonts.ready`, members in the deps) and Minor 9's `MOTION_SYSTEM.md:87` sentence are the lead's.
- R13 Minor 9's `larkCarryOn` verb ("…can carry on: open Record & transcripts > …") is in the Lark block of `lessonWorkspace.ts` (another session's): untouched, for the lead to pass on.
- `useApproverName` (`useLessonReport.ts`) has no caller in the page now; left in place (the hook file is not this round's).

## Suites (run directly on the branch head)

`lesson-workspace` 817 passed (new: the notice set once, whole, with the name while the name read takes 150 ms, in the background and after a stop; the region atomic; the time once in the strip; `meanwhileNotice` and `uncheckedWords` pure cases, approved and rebuilt / edited / refused with a failed check; the bar's one short line with no height query; the list's pen), `lesson-report-approval` 71, `voice-admin` 157, `lesson-monitor-voices-view` 28, `lesson-monitor-view` 49 (the one talk-time sentence, What was recorded through it), `navigation-reachability` 120, `signup-form` 43, `preload-sign-in` 34, `public-paths` 27, `csp-headers` 12, `money-write-paths` 20, `chunk-reload` 22 (new: the error page rendered in jsdom per case: one filled button, its words, no "press Back", Back only where drawn), `lark-imports` 58, `lesson-report-navigation` 4, `session-class-report` 73, `lesson-report-view` 22, `lesson-report-batch` 24, `recorded-lesson-state` 53, `nav-sections` 39, `teacher-pages-c1` 143, `register-draft` 179, and `node --test scripts/finance-reception-navigation.test.mjs` 2 (bundles the preview, c10li.ts included). Not run: `lesson-reports.test.mjs` (run.mjs only). Parse check clean on every changed .ts/.tsx/.mjs.

Tests changed for an intended change (each disclosed beside it in the suite): the notice without a time in rendered A, B, E, F; the failed check's title with an approval on record; the bar's short line (the C9 740 px case and the four Major 2 bar cases now read `REPLACE_SHORT`); the stop's source shape (`stopping`, `learnMeanwhile`); the pilot row's `items-start`; the list's `icon: PenLine`; the talk-time sentence.
