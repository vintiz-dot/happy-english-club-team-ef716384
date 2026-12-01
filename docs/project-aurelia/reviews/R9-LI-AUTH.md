# R9-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 9 (after corrective round C5 and the lead's checkpoint 7 fixes)

Reviewer: independent and read-only. I built none of this and wrote none of the earlier reviews. I read the code at HEAD `16b17292` (main) in the `aurelia-cont` worktree; the candidate under review is `194632c6` (checkpoint 8). In scope:

- `cbca4e58`: the merge of `aurelia/c5-li` (from `9b4b961c`). Its account is `status/C5-LI.md`; I checked each claim against the code and the R9 captures.
- `aurelia/c6-lead` (merged in `08257796`): the speaker key (`9ed40bd7`), sign-in performance (`App.tsx` `AfterSignIn`, the lazy admin unlock gate in `ProtectedRoute.tsx`), and the reset page's signed-out notice (`useAuth.tsx`, `9b4b961c`).
- `11a57f75`: the Page arrival animation fills `backwards` (found by C5-LI).
- Later commits on main are other sessions' work: the voice session (`VoiceGroups.tsx`, `useLessonMonitor.ts`, `VoiceAwardContext.tsx`) and the lesson highlights session. I note where they sit beside Aurelia's work and name them as theirs. They are not scored against Aurelia.

I diffed every LI and auth file between `9b4b961c` and `194632c6`, and the files the later sessions touched between `194632c6` and `16b17292`. **Motion was judged from the code, not seen.** Under the read-only brief I ran no suite, type-check, build or preview.

### What the captures show and do not show

I hashed every R9 capture and looked at each one I rely on. Pixel colours below were sampled from the PNGs.

- **The Report region's first screen is seen in six states at 1280** (ready, problems, approved, changed, refused, class list failed, lesson failed) **and two at 390** (ready, problems). For the first time, the ready and problems captures differ (MD5 `8520de2b…` and `31a0d658…`).
- **`c5li-record-jump-1280.png` and `c5li-report-refused-approve-1280.png` are the same blank 5,293-byte image** (MD5 `44219f0a…`). So the transcript box's capture-shift fix and the Approve section after a refusal are **judged from code**.
- **No capture shows the phone approval bar.** It is absent from `c5li-report-390.png`, and from the teacher set's `r9/teacher/tools-bar-390.png`, which C5-TCH made "scroll the report to the editor so the phone approval bar is fixed to the first screen". This is evidence, not a gap (Major 1).
- **Three strip captures do not match the code's colour for their state:**
  - `c5li-report-approved-1280.png` draws "Approved for families" in the neutral tint. The code gives it the leaf tint.
  - `c5li-report-390.png` draws "Ready to approve" in the neutral tint, while the same state at 1280 is leaf. The strip background samples (239,233,220) at 390 and (229,238,215) at 1280.
  - `c5li-report-refused-1280.png` has a leaf-green icon (52,106,27 at x=354, y=539) beside an ink title.
  See Minor 4.
- **The Processing captures show only the top of the region.** The "Where the audio goes" line (R8 Minor 1) is below the fold in all five, so it is judged from code.
- **Not recaptured in R9:** the lesson reports list, Voices at 390, the pilot reader at 390, sign-in, claim, not-found, the loader, offline and error screens, the reset page's signed-out notice, Who spoke, and any dark mode. For those, R8's (and R7's) captures and judgments stand, and C5's changes are judged from code.

## 1. Verdict

- Lesson workspace (`/teacher/lesson-report/:id`): **81.8/100 - NEEDS REFINEMENT** (R8 79, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **86.4/100 - NEEDS REFINEMENT** (R8 82, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **86.4/100 - NEEDS REFINEMENT** (R8 83.4, bar 95)
- Sign-in, reset, claim (and the bare address): **87.6/100 - NEEDS REFINEMENT** (R8 88.6, bar 92)
- System screens and the public feedback form: **88.4/100 - NEEDS REFINEMENT** (R8 88.4, bar 92)

C5 did most of what its status file says, and most of it is now seen:

- **R8 Major 1 is fixed at desktop width, seen.** The Report region opens with one strip that names the state and its next step:
  - "2 things to fix before approving" with "Show me the first" (`c5li-report-problems-1280.png` y=503-618);
  - "Ready to approve" with an outline Approve (`c5li-report-1280.png`);
  - "Approved for families on 30 Nov 2026, 21:00";
  - "Changed since it was approved: approve again to share the changes";
  - "Not approved yet: the last try was refused", with Try again;
  - "The class list could not be loaded…", with "Load the class list again".
  The draft follows the strip, and the set-up follows the draft. On a phone, Rebuild is a compact outline button, no longer the first full-width control (`c5li-report-390.png` x=97-195; compare `r8/li/c4li-report-390.png`).
- **R8 Minor 3 is fixed, seen.** After a refusal, focus is on "Not yet" (`c5li-approve-refused-dialog-1280.png`, ring at x=569-660, y=592-640).
- **R8 Minors 7, 10 and 11 are fixed, seen:**
  - Voices' tiles no longer wrap;
  - the reset page's access-card link looks like a link;
  - the feedback form's reasons stand at the top, focused.
- **R8 Minors 1, 2, 4 and 8 are fixed in code, or mostly fixed.** One decision, `reportReadiness`, drives the strip and the bar. Privacy sentences show only where they apply. Abandon reasons are said in words.

What keeps every score under its bar:

1. **A new Major, on the flagship's phone form.** The phone approval bar is `sticky` inside `<main className="overflow-auto">`, and the document, not `main`, scrolls. So it never pins. Below `lg`, the strip deliberately carries no Approve and no retry, because "the approval bar carries them, on the same first screen". It does not. On a phone or a tablet, "Ready to approve" has nothing to press, and Approve is at the end of the whole draft.
2. **R8 Major 2 is still open, now for two rounds** (another session's file). "Your answers also teach the laptop each child's voice" stays on both lesson pages. The voice session edited `VoiceGroups.tsx` after the candidate and left it.
3. **Smaller residue:**
   - the strip says green "Approved" over a rebuilt draft families have not seen;
   - "Not approved" three times on one first screen, and the lesson failure twice;
   - a red box for an ordinary draft;
   - captured colours that did not settle;
   - a stopped recording still drawn and worded as a failure, and a raw run code;
   - "Now: Transcribed." for a lesson that is not transcribed;
   - Voices' age said three times;
   - the sign-out redirect still pushed on public pages other than reset;
   - carried items: the shell strip's clip, the paper mark, the round mark, press compression, the playhead.

Sign-in falls 1 point, and it is not a regression in Aurelia's code. Performance was rated 5 in R8 for the bare-address diet. The checkpoint 7 external review then measured mobile sign-in at Lighthouse 79 and LCP 3.51 s. The lead's work improved this, but the gates are still missed (KNOWN_ISSUES A41). An interface that misses its own performance gates is not "exceptional".

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:**<br>- One calm strip, then hairline sections (`c5li-report-1280.png`).<br>- The strip's Approve is an outline, so the region keeps one filled button.<br>- "Staff only" sits in the Section's action (`TeacherLessonReportReview.tsx:101-114`).<br>- The dialog no longer leaves "part." alone (`c5li-approve-refused-dialog-1280.png` y=310-336).<br>**Against:**<br>- "Staff only" is placed three ways: before its label in "Built from" (y=651-680), right-aligned in sections, and inline after "Each child (5)" (`c5li-recording-stopped-1280.png` y=875-900).<br>- Captured colours that disagree with the code (Minor 4).<br>- A red box for an ordinary draft (Minor 3). |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:** R8 Major 1 is fixed and seen. The first screen names the state and its next action in every desktop capture.<br>**Against:**<br>- "Not approved" is said three times on the refused first screen: the chip at y=373, the title at y=542 and the sub-line at y=587.<br>- The lesson failure is said twice, back to back (`c5li-lesson-failed-1280.png` y=337, y=412).<br>- "Now: Transcribed." reads as done (Minor 6).<br>- On a phone the strip has no action, and the bar is not there (Major 1). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:**<br>- `jumpTo` is smooth only at "full" (`:343`).<br>- The dialog restores focus after busy ends (`ConfirmDestructiveDialog.tsx:77-79`).<br>- No spinner in the approve or build paths.<br>**Against:**<br>- The strip changes state in place under the shell-wide `* { transition: color, stroke 200ms }` (`index.css:792-797`). A status whose meaning changes cross-fades its colours (Minor 4).<br>- Press compression is still `motion-safe:active:scale-[0.98]`, keyed to the OS, not to the app's Off (`button.tsx:50`).<br>- VoiceGroups' saving mark is a frozen `Loader2` glyph, frozen from outside (`voiceGroupsFrame.ts:18`). |
| Functional completeness | 15 | 4 | 12.0 | **Good:**<br>- The four-plus-one class-list states.<br>- A refusal is said only once Approve can run again.<br>- `audioPrivacyOf` says only the sentences that apply.<br>- `abandonWords` replaces the raw code.<br>- `monitorOnFor` reads no new table.<br>**Against:**<br>- Green "Approved" over a rebuilt draft (Minor 1).<br>- A stopped recording is still a failure in colour, icon and two step lines, and the retry step prints a raw run code (Minor 5).<br>- R8 Major 2 (another session's file). |
| Navigation and discoverability | 10 | 5 | 10.0 | **Good:**<br>- "Show me the first" lands on a field.<br>- The tabs, the header and the bar read one decision.<br>- Back returns to where the teacher came from.<br>**Minor:** after a refusal, the strip has no way to the reason (Minor 7). |
| Responsive behaviour | 8 | 3 | 4.8 | **Against:**<br>- The phone approval bar never pins (Major 1, seen in two captures), and the strip hides its Approve and retry below `lg`.<br>- The shell strip is still clipped with no fade ("Lesson monitor" and a cut "E" at x=440, y=98, in `c5li-report-390.png`).<br>**Good:** the compact Rebuild. |
| Accessibility | 7 | 5 | 7.0 | **Good:**<br>- Focus returns to the safe action after a refusal, seen.<br>- The speaker key is one `dt` and one `dd` per group, in full ink, and the `ml-7` indent matches the 20 px mark plus its 8 px gap (`speakerKinds.tsx:112-131`).<br>- The per-line Play buttons are 44 px in both homes (`voiceGroupsFrame.ts:16`).<br>- Every spoken name starts with its visible label.<br>- The strip is never colour alone (icon and words).<br>**Not judged:** a screen reader in use. |
| Performance | 5 | 4 | 4.0 | Unchanged:<br>- the playhead lives at the top of the workspace;<br>- every keystroke `structuredClone`s the draft (`:248`). |
| Design consistency | 5 | 4 | 4.0 | **Against:**<br>- VoiceGroups is still restyled from outside; its frame now lives in a shared file used by two pages (`voiceGroupsFrame.ts`).<br>- Two disclosure builds for the same job: the pilot's hand-made "Where the audio goes" (`TeacherLessonReports.tsx:119-143`) and `ServerDetails` elsewhere. |
| **Total** | | | **81.8** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** the pilot is seen at 1280 for the first time in two rounds. The privacy box is one line and a disclosure (`c5li-monitor-1280.png` y=363-454), the rows are hairline.<br>**Against:** the row's own action (open the report here) has no affordance, while the second action has an arrow; rows with and without a lesson look uneven (Minor 9). The list itself was not recaptured. |
| Information hierarchy and usability | 15 | 5 | 15.0 | The first report is at y=533, under one sentence of privacy. Where the audio goes is one press away (R8 "raise" 3 done, seen). New reports are badged. |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** the disclosure chevron turns only at motion above "off", with `motion-reduce:transition-none` (`TeacherLessonReports.tsx:131`).<br>**Against:** VoiceGroups' saving mark is now frozen here too: a still broken-circle glyph as the only "Saving" sign. |
| Functional completeness | 15 | 4 | 12.0 | **Good:** the three privacy sentences are seen (`c5li-monitor-privacy-1280.png` y=440-622), each with its condition.<br>**Against:** R8 Major 2's "teach the laptop" sentence still renders in this reader's voice groups (another session's file). |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged and strong. |
| Responsive behaviour | 8 | 4 | 6.4 | Not captured at 390. |
| Accessibility | 7 | 5 | 7.0 | **Good:**<br>- The disclosure has `aria-expanded` and `aria-controls` and a 44 px target.<br>- VoiceGroups' select and Plays are 44 px here now (`TeacherLessonReports.tsx:292-298`).<br>- Each row's link is named with its lesson. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 4 | 4.0 | **Against:**<br>- A hand-made disclosure where the kit's exists.<br>- shadcn `Button` / `Input` remain in the feedback part. |
| **Total** | | | **86.4** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** the tiles fit ("Partly out of date" on one line, `c5li-voices-stale-1280.png` x=925-1043, y=597), and one paragraph is left.<br>**Against:**<br>- "What these figures are" sits alone in a band of empty paper (y≈430-540).<br>- Refresh floats mid-header, aligned with neither the title nor the status line (y=370-414). |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Against:** the age is still given three times on the first screen, now in one unit: the badge (y=330), the verdict's right side (y=818) and the facts line (y=895, with "Out of date after 36 hours"). |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged. |
| Functional completeness | 15 | 5 | 15.0 | **Good:**<br>- R8 Minor 8 is fixed in code: the Privacy region is true before and after `20261130210000`, and a suite reads the newest key list.<br>- The stale verdict is past tense and never green, seen.<br>**Minor:** the failure detail blames the database for a network error (Minor 10). |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | Refresh is compact on a phone in code (`VoiceObservatory.tsx:101-111`). Not captured at 390. |
| Accessibility | 7 | 5 | 7.0 | Unchanged and good. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 4 | 4.0 | **Good:** "Details for the developer" is on a shared disclosure, seen.<br>**Against:** that disclosure is `ServerDetails`, imported from `components/lessonWorkspace` into admin and used for a figures explanation. A feature component stands in for the kit's `Disclosure`. |
| **Total** | | | **86.4** | |

### Sign-in, reset, claim and the bare address (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Against:**<br>- The access card's arrow hangs between its two lines, underlined as a separate scrap (`reset-failedlink-390.png` x=258-272, y=640-655; Minor 8).<br>- The mark is still the pale 60 KB PNG (x=82-125, y=25-63). |
| Information hierarchy and usability | 15 | 5 | 15.0 | The failed link is one action, with the way to the access card under it (seen). |
| Animation and interaction (code) | 15 | 4 | 12.0 | Press compression is OS-keyed (`button.tsx:50`). |
| Functional completeness | 15 | 5 | 15.0 | **Good:** the reset page keeps its signed-out notice (`useAuth.tsx:56`, code), and the bare address replaces its entry (`Index.tsx:34`). |
| Navigation and discoverability | 10 | 4 | 8.0 | **Good:** the Back trap and the invisible link are fixed.<br>**Against:** on every other public page (`/claim`, `/feedback`), SIGNED_OUT still pushes `/auth`, and without `replace` (Minor 11). R8's fix (`isPublicPath` + `replace`) was applied to one path. |
| Responsive behaviour | 8 | 5 | 8.0 | Unchanged. |
| Accessibility | 7 | 4 | 5.6 | The link is 44 px and underlined. Nothing exceptional. |
| Performance | 5 | 4 | 4.0 | **Good:** the entry fell from 863 to 627 kB (framer-motion out, `AfterSignIn`, the lazy unlock gate). The code is sound: the providers stay mounted after a sign-out.<br>**Against:**<br>- The gates are still missed (A41).<br>- `PERFORMANCE_REPORT.md` section 6 does not hold the checkpoint 8 measurements the ledger points to. Its last commit is `7fa2d612`, and the section ends at `b1a6ee8e`.<br>- After the candidate, the voice session's always-on provider grew `VoiceAwardContext.tsx` by 1,186 lines of the entry's static graph. That is not Aurelia's, but the 627 kB figure is now stale. |
| Design consistency | 5 | 4 | 4.0 | The shell still draws `/favicon.jpg` as a round green disc (`c5li-report-1280.png` x=12-46). |
| **Total** | | | **87.6** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | The alert is bilingual and listed, with fields marked in place (`c5li-feedback-refused-390.png` y=14-180, y=412-557, y=639-698). The mark is still pale. |
| Information hierarchy and usability | 15 | 5 | 15.0 | The reasons come first. |
| Animation and interaction (code) | 15 | 4 | 12.0 | The scroll to the alert follows the motion level (`ReceptionFeedback.tsx:99-104`). The loader, offline and error screens are still not captured. |
| Functional completeness | 15 | 5 | 15.0 | Focus moves only on Send, never while a field is fixed. The insert is unchanged. |
| Navigation and discoverability | 10 | 4 | 8.0 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | **Good:** R8 Minor 11 is fixed, seen at 390.<br>**Against:** the loader, offline and error screens are unseen at 390 (R8's condition for a rise). |
| Accessibility | 7 | 5 | 7.0 | `role="alert"`, focus to the alert, `aria-invalid` in place. |
| Performance | 5 | 4 | 4.0 | The 60 KB mark. |
| Design consistency | 5 | 5 | 5.0 | Unchanged. |
| **Total** | | | **88.4** | |

## 3. R8 findings: status

| R8 finding | State in R9 | Evidence |
|---|---|---|
| Major 1: the Report region's first screen said nothing about readiness | **Fixed at desktop, seen; partly on a phone** | The six desktop strip captures, and `c5li-report-390` vs `r8/li/c4li-report-390`. On a phone the strip carries no action by design and the bar it relies on never pins (new Major 1). |
| Major 2: "teach the laptop" (another session's file) | **Not fixed** | `src/lib/lessonMonitorVoices.ts:35`, `VoiceGroups.tsx:17`, `lessonMonitorVoices.ts:4` ("The overnight job"). The voice session changed `VoiceGroups.tsx` after the candidate (+69 lines) and left it. Since its auto-teach ("Learned by itself") it is also incomplete: answers are no longer the only teacher. |
| Minor 1: the privacy line dropped "no report, the audio stays" | **Fixed in code; the pilot's three sentences seen** | `lessonMonitor.ts:40-42`, `audioPrivacyOf` (`lessonWorkspace.ts:538-554`), `ProcessingLifecycle.tsx:60-66`. Each workspace case is below the fold in the captures. The owner has still not confirmed the wording (HANDOFF decision 5: "Not touched"). |
| Minor 2: "Ready" twice beside a refusal; the lesson failure four times | **Mostly fixed** | The refusal is seen with no "Ready" and Try again; the Approve section's error has no retry of its own (code, `:746-749`). Residue: the lesson failure is still said twice in the header (`c5li-lesson-failed-1280` y=337 and y=412), and "Not approved" three times (Minor 2). |
| Minor 3: focus after a refusal | **Fixed, seen** | `c5li-approve-refused-dialog-1280.png`; `ConfirmDestructiveDialog.tsx:66, 77-79, 121`. |
| Minor 4: a raw `switch_off`; "failed" twice; absence as permission | **Partly fixed** | Words: "The recorder was switched off for this class." (seen, y=565). "There is no lesson monitor report for this lesson." (seen, y=611). "for this login" is dropped (seen, y=762). Residue (Minor 5): still red and an X; "a failed recording" in two step lines (`lessonWorkspace.ts:263, 277`, seen); a raw run code in the retry step (`:290`). |
| Minor 5: the phone bar's short hairline; "part." alone | **Dialog fixed, seen; the bar is in code only** | `-mx-8 px-8 sm:-mx-12 sm:px-12` (`:813`). The bar itself is never on screen (Major 1). |
| Minor 6: VoiceGroups from outside, in one home | **Partly fixed** | One frame file, applied in both homes, and the per-line Play is covered. The owner's change is not made. |
| Minor 7: Voices' wrap and the age four times | **Mostly fixed, seen** | The tiles do not wrap; one unit; one paragraph; the basis is behind a disclosure. The age is still said three times (Minor 10). |
| Minor 8: Voices' Privacy described the pre-`20261130210000` check | **Fixed in code** | `PrivacySection.tsx:33-41`. Not captured. |
| Minor 9: the Back trap; the reset notice unreachable | **Partly fixed** | `Index.tsx:34` `replace` (code). The reset path is exempt (`useAuth.tsx:56`, code; not recaptured). Other public pages are not exempt (Minor 11). |
| Minor 10: the access-card way did not look like a link | **Fixed, seen; craft residue** | `reset-failedlink-390.png` y=627-662; `ResetPassword.tsx:242-252`. The arrow placement is Minor 8. |
| Minor 11: the feedback reasons below the fold | **Fixed, seen** | `c5li-feedback-refused-390.png`. |
| The `c4li-record-failed` shift | **Fixed in code; not seen** | `TranscriptPlayer.tsx:363-371` (`relative` on the scroll box, so the `sr-only` words clip). `c5li-record-jump-1280.png` is blank. |
| R7 Minor 7: the Lark card (another session's) | **Not fixed** | No Aurelia change. |
| R5 Minor 8: the playhead redraws the workspace | **Not fixed** | - |
| R5 Minor 9: the shell strip clipped with no fade | **Not fixed, seen** | `c5li-report-390.png` x=440, y=98. |
| R5 Minor 13: the paper mark | **Not fixed, seen** | `reset-failedlink-390.png` x=82-125. |
| R5 Minor 14: the shell's round mark | **Not fixed, seen** | Every 1280 capture, top-left. |
| Press compression keyed to the OS | **Not fixed** | `button.tsx:50`. |
| Checkpoint 7: the speaker key | **Fixed in code; not captured** | `speakerKinds.tsx:112-131`. |
| Checkpoint 7: mobile sign-in performance | **Improved; gates missed** | `App.tsx:23-35, 165-171`; `ProtectedRoute.tsx:7-8, 71-72`; A41. The evidence is not in the file the ledger names. |
| Checkpoint 7: the reset page's notice after a sign-out | **Fixed in code** | `useAuth.tsx:52-57`. |

## 4. New findings, most severe first

No Blocker.

### [Major] 1. On a phone or a tablet the approval bar never pins, so "Ready to approve" has nothing to press and Approve is at the end of the whole draft

Evidence:

- **`c5li-report-390.png`:**
  - the draft's fieldset starts at y≈681 with "Staff only · Built from", well inside the 844 px frame;
  - a `sticky bottom-0` child of that fieldset would sit at y≈774-844;
  - nothing is there: the strip says "Ready to approve" with no button (y=502-648).
- **`r9/teacher/tools-bar-390.png`:**
  - the preview scrolls the editor to fill the screen ("The lesson", "Objectives (2-4)"), to show "the phone approval bar fixed to the first screen" (`status/C5-TCH.md:22`);
  - there is no bar;
  - the classroom-tools tab rose one 72 px dodge step, off the objective field (y=700-756 vs 772-828), not above a bar (`ClassroomToolsLauncher.tsx:158, 216-218`).
- **Code:**
  - the bar is `sticky bottom-0 … lg:hidden` (`TeacherLessonReportReview.tsx:813`);
  - its scroll container is `<main className="flex-1 overflow-auto …">` (`Layout.tsx:639`);
  - the shell is `min-h-screen` (`Layout.tsx:289`), so `main` grows with its content and the *document* scrolls;
  - an `overflow: auto` ancestor is the sticky box's scrollport even when it never scrolls, so the bar stays where it is laid out, at the end of the draft;
  - C5-LI's own measurement confirms `main` is a scroll container: "scrollIntoView … scrolled `<main>` by 282 px as well as the document".
- **The strip relies on the bar:**
  - it hides its Approve and its class-list retry below `lg` (`:372`, `:377`);
  - its own comment says "on a phone the approval bar carries them, on the same first screen" (`:363-364`);
  - `status/C5-LI.md` and the ledger repeat it.
- **Same pattern, same fault, another session's file:** `LessonHighlightsReview.tsx:293` (the lesson highlights session).

Why it matters:

- This is the flagship's main task on the device a teacher has in class.
- Below 1024 px, a ready report says "Ready to approve" and offers nothing.
- A refused approval says "Not approved yet: the last try was refused" with no Try again.
- A failed class list offers no retry until "Each child".
- The only Approve is after every section of the draft. That is the hierarchy R8 Major 1 asked to fix, back again on the phone, and the claim that fixed it is not true there.

Fix:

- **Either** stop `main` being a scroll container: `overflow-x-clip` instead of `overflow-auto` in `Layout.tsx:639` (`clip` makes no scroll container, so `sticky` resolves against the viewport). Check that no page relied on `main` scrolling; the document already does.
- **Or** make the bar `fixed inset-x-0 bottom-0` below `lg`, give the editor matching bottom padding, and keep the launcher's lift.
- Then recapture `c5li-report-390`, `c5li-report-refused` at 390 and `c4-tools-bar` at 390 and 768. The bar must be pinned mid-draft in each.
- A jsdom case cannot catch this, so add a Chromium check that the bar's `getBoundingClientRect().bottom` equals the viewport height while the fieldset is in view.
- Tell the lesson highlights session about `LessonHighlightsReview.tsx:293`.

### [Major] 2 (carried; another session's file). The voice-groups intro still says the teacher's answers "teach the laptop"

The status is in the R8 table above. The fix is as R8 wrote it, plus one change: since the voice session's auto-teach, the sentence should not claim the answers are the only teacher. For example: "Your answers, and readings the lesson monitor is sure of, teach the lesson monitor each child's voice (only children whose parents agreed to voiceprints)." Owner: the voice session, via the lead (`src/lib/lessonMonitorVoices.ts:35`, `:4`; `VoiceGroups.tsx:17`).

### [Minor] 1. The strip says green "Approved for families" over a draft families have not seen

Evidence:

- `reportReadiness` takes `edited` only from edits made on this page (`lessonWorkspace.ts:1494-1497`).
- The page resets `touched` whenever a new run loads (`TeacherLessonReportReview.tsx:221-229`).
- So after **Rebuild** on an approved report, the new AI draft reads "Approved for families on <date>" in the success tone. C5's own review commit `580e0a55` names exactly this case as wrong: "never the green Approved over changes families have not seen".
- The draft row already carries `finished_at` (`useLessonReport.ts:123`, `select("*")`).
- Related, and older than Aurelia: reopening an approved report loads the AI's original draft, never the approved version. `approve_lesson_report` does not write the draft back. The teacher's earlier comments and edits are absent, and "Changed since it was approved" then compares against the wrong thing.

Fix:

- When `row.finished_at > approved.approved_at`, use the "changed" state worded "Rebuilt since it was approved: approve again to share it".
- On a reopened approved report, say once, in the sub-line, "This page shows the AI's draft; families see the version approved on <date>."
- Loading the approved version back is a data change: record it as "needs backend", do not build it here.
- Add both cases to the `reportReadiness` suite.

### [Minor] 2. One state said three times, and the lesson failure twice

Evidence:

- `c5li-report-refused-1280.png`: the header chip "Approved for families: not yet" (y=373); the strip "Not approved yet: the last try was refused" (y=542); its sub-line "Not approved: no family sees any of it until you approve." (y=587).
- `c5li-report-1280.png`: the chip and the sub-line say "not approved" twice.
- `c5li-lesson-failed-1280.png`: the header description "The lesson's details could not be loaded" (y=337, `:864`) stands directly above the `ErrorState` "This lesson's details could not be loaded" (y=412, `:902`). C5 says the failure is "said once".
- The strip then says "Waiting for the lesson's details" with an hourglass (y=643). Nothing is loading: the page waits for the teacher's Try again.

Fix:

- With a draft on the Report region, the sub-line drops "Not approved:" ("No family sees any of it until you approve.").
- When `lesson.isError`, the header description is empty.
- The strip reads "Approve needs the lesson's details: press Try again above", with no hourglass.

File: `TeacherLessonReportReview.tsx`.

### [Minor] 3. An ordinary draft opens in a red box

Evidence:

- `c5li-report-problems-1280.png` y=503-618 and `-390.png` y=502-700: the whole strip is `hec-danger-tint`, with a danger title. The bar's "N to fix" is danger too (`:817`).
- A fresh AI draft with one undecided name suggestion or an empty quiz is the normal case, not an error.

Why it matters: the contract's status ladder keeps red for failures (`DESIGN_CONTRACT.md` §2, "Warning / Error: hec-warn / hec-danger"). Every report a teacher opens would greet them with the error colour, which weakens it for the real failures on the same strip ("The class list could not be loaded").

Fix: give `fix` the tone `"warn"` in `reportReadiness` (`lessonWorkspace.ts:1480`), and use `text-hec-warn` in the bar. Keep danger for `list_failed` and `no_lesson`.

### [Minor] 4. The strip's colours did not settle in three captures

Evidence:

- "Approved for families" is drawn neutral (`c5li-report-approved-1280.png`: strip (239,233,220), ink title (19,29,53)). The code gives it leaf (`:976-978`; `lessonWorkspace.ts:1471`).
- "Ready to approve" is neutral at 390 and leaf at 1280.
- In `c5li-report-refused-1280.png` the refusal's icon is leaf green (52,106,27, x=354, y=539) beside an ink title.
- Each strip is one element whose words change in place. Every element carries the shell-wide `transition-property: background-color, border-color, color, fill, stroke; 200ms` (`index.css:792-797`), and reduced motion zeroes it only when the emulation applies.

Why it matters: a green mark beside "refused" is exactly the mixed signal R8 Minor 2 asked to remove. If the captures were not under reduced motion, the review's other captures are not either.

Fix:

- Recapture the three after a 500 ms settle, with reduced motion confirmed (`matchMedia('(prefers-reduced-motion: reduce)').matches` logged).
- If it reproduces in Chromium at normal motion, add `transition-none` to the strip and its icon: a status that changes meaning should change at once.
- Say in the status file what was found.

### [Minor] 5. A recording stopped on purpose is still drawn and worded as a failure, and a raw run code remains

Evidence:

- The header chip is red with an alert icon: "Recorded in class: stopped" (`c5li-recording-stopped-1280.png` y=360-386). The step has an X icon (y=565). The state is still `failed`, with only `stateWord` changed (`lessonWorkspace.ts:256-257`).
- The step lines say "Nothing more is uploaded for a failed recording." and "A failed recording is not transcribed." (`c5li-processing-stopped-1280.png` y=741, y=892; `lessonWorkspace.ts:263, 277`).
- The retry step prints the run's code: `` `The last attempt failed${i.runReason ? ` (${i.runReason})` : ""}.` `` (`:290`). This is the class of R8 Minor 4.
- The recorder's own list does both (`recordedLessonState.ts:152`, "on that date", and `:164`, the raw reason; another session's file).

Fix:

- Add a `stopped` step state: neutral tone, a stop icon, "Nothing is uploaded after the recorder was stopped." and "A stopped recording is not transcribed."
- Word run reasons through a table like `REFUSED_WORDS`; anything unknown reads "it did not finish". Never print a code.
- Offer `abandonWords` to the recorder session.

### [Minor] 6. "Now: Transcribed." for a lesson that is not transcribed

Evidence: `c5li-processing-waiting-1280.png` y=567 reads "Now: **Transcribed.** Waiting to be transcribed.". `c5li-processing-off-1280.png` reads "Now: **Transcribed.** It will not be transcribed…". The header chips read "Transcribed: in progress" and "Transcribed: will not happen". The steps are named as past participles and printed as the current step.

Why it matters: the first word a teacher reads says the opposite of the state.

Fix: give the current-step line the step's own words ("Now: waiting to be transcribed."), or name the steps as nouns ("Transcription: in progress"). Files: `ProcessingLifecycle.tsx`, the step titles in `lessonWorkspace.ts`.

### [Minor] 7. After a refusal the reason is far from the strip, and the dialog contradicts itself

Evidence:

- The dialog says "Close this to see the details, then try again." while its own "Approve and share" stays enabled beside it (`c5li-approve-refused-dialog-1280.png` y=453-638).
- The details are in the Approve section at the end of the draft (`:746-749`).
- The strip has no way there (`c5li-report-refused-1280.png`).
- The page's button says "Try again"; the dialog's says "Approve and share".

Fix:

- Add "See why" to the strip's refused state (`jumpTo` → `lr-approve`).
- Dialog line: "Your edits are kept. Try again now, or press Not yet to read the details on the page."
- After a refusal, name the dialog's primary "Try again".

### [Minor] 8. The access card's arrow hangs between its two lines

Evidence: `reset-failedlink-390.png` x=258-272, y=640-655. The `→` follows a two-line `BiLine`, so it centres between the lines and gets its own underline (`ResetPassword.tsx:248-251`).

Fix: put the arrow at the end of the English line only, or drop it. Underline the text, not the arrow.

### [Minor] 9. The pilot list: the row's main action has no affordance, and "you noted 6 min" says nothing

Evidence:

- `c5li-monitor-1280.png` y=518-645: each row's title opens the report here (`TeacherLessonReports.tsx:157`), with no arrow or word. Only the second action, "Open lesson workspace →", looks pressable, and a row without a lesson has none.
- "you noted 6 min" (y=597) is the minutes the teacher said the report took them (`:445-451`).

Fix: add a chevron, or "Open report", to the row button. Write "took you 6 min".

### [Minor] 10. Voices: the age three times, and a network error blamed on the database

Evidence:

- `c5li-voices-stale-1280.png`: the badge "Out of date: published 3 days ago" (y=330), the verdict's right side (y=818) and the facts line (y=895).
- `c5li-voices-fail-1280.png` y=506: "The database said: TypeError: Failed to fetch". A fetch that failed never reached the database (`VoiceObservatory.tsx:130`).

Fix:

- Drop the verdict's right-hand age; the badge and the facts line keep it.
- For a `TypeError` / `Failed to fetch`, write "The request did not reach the database: <message>".
- Use the kit's `Disclosure` for "What these figures are", not `ServerDetails`.

### [Minor] 11. The sign-out redirect is still pushed on public pages other than reset

Evidence: `useAuth.tsx:56` exempts only `/auth/reset-password`, and uses `navigate("/auth")` without `replace`. A sign-out in another tab, or an expired session, still throws a visitor's half-typed message on `/feedback`, or a family part-way through `/claim`, to sign-in. Back then returns to the page that redirected. R8's fix asked for `isPublicPath` and `replace`.

Fix: `if (!isPublicPath(location.pathname)) navigate("/auth", { replace: true })`, reusing `StartupGuard`'s list.

### Process notes (not scored)

- `PERFORMANCE_REPORT.md` section 6 does not contain the checkpoint 8 numbers the ledger cites ("bare address LCP 7.6 → 4.2 s, sign-in FCP 3.6 → 2.5 s, JS 1,015 → 837 kB"). The file was last changed in `7fa2d612`. The ledger's figures have no table or method behind them. Add them, with the run profile.
- Beside Aurelia's work, by other sessions after the candidate:
  - **The voice session:**
    - `VoiceGroups.tsx` keeps a filled "Yes, <child>" in every ordinary group, so "Who spoke" shows many filled buttons;
    - its frame selectors still match (`data-voice-group`, `data-group-spans`, `li>button`, `select`);
    - `VoiceAwardContext.tsx` grew the sign-in entry's static graph (A41 already names the voice context as one to move out). Re-measure the entry at `16b17292`.
  - **The lesson highlights session:** `LessonHighlightsReview.tsx:293` has Major 1's sticky bar.

### Carried, still open (fixes as written in R8, R7 and R5)

- R5 Minor 8: the playhead at the top of the workspace.
- R5 Minor 9: the shell strip clipped with no fade.
- R5 Minor 13: the paper mark.
- R5 Minor 14: the shell's round mark.
- Press compression keyed to `useMotionLevel()`.
- R7 Minor 7: the Lark card (another session's).
- VoiceGroups' own change (another session's).

## 5. What would raise each score to its bar

### Lesson workspace: 81.8 → 95

1. **Responsive (3 → 5):**
   - Major 1, with the bar seen pinned at 390 and 768;
   - the shell strip's fade (R5 Minor 9).
2. **Hierarchy (4 → 5):** Minors 2, 6 and 7.
3. **Functional (4 → 5):**
   - Minors 1 and 5;
   - Major 2, fixed by its owner.
4. **Craft (4 → 5):**
   - Minors 3 and 4;
   - "Staff only" one way (the Section action) in "Built from" and "Each child" too;
   - dark captures of the Report region.
5. **Animation (4 → 5):**
   - the strip out of the global colour transition (Minor 4);
   - press compression on `useMotionLevel()`;
   - "Saving…" in words in VoiceGroups (its owner).
6. **Performance (4 → 5):** the playhead in a small store; edits without a whole-draft `structuredClone`.
7. **Consistency (4 → 5):** VoiceGroups changed by its owner, then `voiceGroupsFrame.ts` deleted; one disclosure build.

### Lesson reports list and pilot: 86.4 → 90

1. Minor 9.
2. Recapture the list and the pilot at 390.
3. Major 2, fixed by its owner.

### Voices: 86.4 → 95

1. Minor 10.
2. Align Refresh with the title, and close the empty band around "What these figures are".
3. Capture at 390, light and dark.
4. The kit's `Disclosure` (consistency).

### Sign-in, reset, claim: 87.6 → 92

1. Minors 8 and 11.
2. Performance:
   - meet A41's gates, or at least show the checkpoint 8 measurement in `PERFORMANCE_REPORT.md`;
   - keep the entry at or under 627 kB after the voice session's provider.
3. The mark as an inline vector (needs the owner's logo).
4. The same mark in the shell.
5. Press compression on `useMotionLevel()`.

### System screens and feedback: 88.4 → 92

1. Minor 11 (the feedback form is where a lost message hurts).
2. The mark.
3. Capture the loader, offline and error screens at 390 and 1280, light and dark.

## 6. Genuinely good: keep it

- **`reportReadiness`: one decision for the strip and the bar.** It orders problems, the lesson's read, the class list, a refusal, edits, then approval. A refusal is said only once Approve can run again. It is pure and tested. Extend it (Minor 1); do not fork it.
- **The dialog's focus return.** It is one effect keyed on failure and busy, and a rendered case fails on the old dialog.
- **`audioPrivacyOf` and `MONITOR_PRIVACY`.** Each lesson gets only the sentences that apply to it. No number of days is said that the page did not read. The pilot keeps who may open a report in view and puts the rest behind one press.
- **`abandonWords`.** Server reasons go into words, and anything unknown reads as "did not finish". Apply the same rule to run reasons.
- **The feedback form's alert at the top.** Focus moves only on Send, never while a field is being fixed.
- **The capture-shift diagnosis** (`TranscriptPlayer.tsx` `relative`). It was found by measuring in Chromium, not guessed.
- **`AfterSignIn`.** It loads the profile picker, announcements and recorder boot only after a first sign-in, and keeps them mounted after a sign-out, so each still sees the user go.

## 7. What I could not judge

- **The phone approval bar in any working form.** No capture shows it, and two show its absence (Major 1). Its full-bleed hairline (R8 Minor 5) is in code only.
- **The Approve section after a refusal, and the Recording jump:** both captures are blank (`44219f0a…`).
- **The Processing privacy line:** below the fold in every Processing capture.
- **The reset page's signed-out notice, sign-in, claim, not-found, the loader, offline and error screens, Voices and the pilot at 390, the lesson reports list, and Who spoke:** not recaptured in R9.
- **Dark mode:** no R9 capture.
- **Motion:** from code only. Whether the strip's colours lag in a real browser (Minor 4) is inferred from three captures that disagree with the code; I could not watch it.
- **Performance figures:** the entry sizes are the ledger's. I measured nothing, and the report file does not hold the checkpoint 8 runs.
- **The Vietnamese:** "Dùng thẻ truy cập của tôi" is a draft for the owner. The privacy sentences wait for decision 5.
- **Suites, type-check and lint:** not run (read-only brief).
