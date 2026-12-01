# R11-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 11 (after corrective round C7 and the lead's R10 shell fixes)

Reviewer: independent and read-only. I built none of this and wrote none of the earlier reviews. I read the code at HEAD `6108df03` (main) in the `aurelia-cont` worktree. The candidate is `4677a6ca`, deployed at https://ccd98aa1.happy-class-mate.pages.dev. In scope:

- **C7-LI**, merged as `4677a6ca` (`aurelia/c7-li`, commits `e89b65c2` .. `31c9b948`). Its account is `status/C7-LI.md`; I checked each claim against the code and the R11 captures.
- **The lead's `18605fb7`**, the parts in my areas:
  - the constant preload script, with its sha256 in `public/_headers`;
  - `StartupGuard.tsx` reading `src/lib/publicPaths.ts`;
  - the `UnderlineTabs` resize observer and its `MOTION_SYSTEM.md` row;
  - the Toaster offset;
  - `--hec-sticky-top`.

**Motion was judged from the code, not seen.** Under the read-only brief I ran no suite, type-check, build or preview. I fetched one thing: the deployed candidate's HTML and response headers (one `curl`, signed out). I hashed its inline scripts against the Content-Security-Policy with a scratch script in my own scratchpad.

### What the captures show and do not show

I hashed all 24 R11 LI captures and looked at every one I rely on. Two are byte-identical: `approved-asked-again-1280.png` = `approved-approve-1280.png`. The fold hides the draft, so the one difference (a pending name suggestion) cannot show. The capture proves the outcome the claim names (no "to fix", no Approve). It cannot prove that the fixture asked again; that rests on the code and the suite.

**Seen for the first time:**

- **The approved report with nothing new** at 1280, light and dark (`approved-approve-1280.png`, `approved-approve-dark-1280.png`): no Approve anywhere. "Nothing here needs approving" is at Approve and share.
- **The replace dialog** at 1280 and 390 (`replace-dialog-*.png`):
  - the danger tone and "Replace the report families see?";
  - the corrections line, and "Replace what families see";
  - focus is on "Not yet".
- **The approval read failing** (`approval-failed-1280.png`).
- **The first phone screen of a ready report** at 390 and 768 (`phone-first-390.png`, `phone-first-768.png`): "Ready to approve" once, and the bar's one line is Approve.
- **The tablet objectives** (`objectives-768x1024.png`).
- **The fix bar** (`phone-fix-390.png`).
- **The stopped and retry Processing states** (`processing-stopped-1280x1400.png`, `processing-retry-1280.png`).
- **The pilot reader** (`monitor-1280.png`) and **the list** (`list-1280.png`).
- **Voices** light, dark and failed (`voices-*.png`).

**Promised but not on screen:**

- **The Approve section after a refusal: fourth round.**
  - `refused-approve-1280.png` is not folded. It shows the strip, "Built from" and "The lesson" with its Title fields. Approve and share, with its error and Details, is not on screen.
  - `refused-approve-390.png` shows the strip and the bar's first row only.
  - So the refusal's error at Approve and share is still **judged from code**.
- **The bar's words on the approved and rebuilt first phone screens.**
  - `phone-first-approved-390.png` and `phone-first-rebuilt-390.png` show only a hairline at y=833, and nothing of the bar's words.
  - This is the product, not the capture (new Minor 1). The fold-free first screen is exactly what a teacher sees.
- **"What was recorded" and the page's end.** `record-jump-1280x2000.png` ends at y=2000, eight lines into a 20-line transcript. The transcript box is on the page now and the sidebar reaches the bottom. Neither "What was recorded" nor the end of the page is reached.
- **Not delivered**, though `C7-LI.md` lists them:
  - the list, the pilot and Voices at 390;
  - `c7li-monitor-privacy` ("Where the audio goes" opened);
  - the refused and fix bars at 768.
  - `phone-first-768.png` is 768 x 900, not 768 x 1024.
- **Sign-in** is captured at 390 and 1280 and looks as in R10. Reset, claim, feedback and the loader / offline / error screens were not recaptured. R9's and R8's judgments of them stand.

## 1. Verdict

- Lesson workspace (`/teacher/lesson-report/:id`): **83.4/100 - NEEDS REFINEMENT** (R10 83.4, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **89.4/100 - NEEDS REFINEMENT** (R10 87.4, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **90.4/100 - NEEDS REFINEMENT** (R10 89.4, bar 95)
- Sign-in, reset, claim (and the bare address): **89.6/100 - NEEDS REFINEMENT** (R10 86.6, bar 92)
- System screens and the public feedback form: **90.4/100 - NEEDS REFINEMENT** (R10 90.4, bar 92)

**C7 did what R10 asked, and most of it is seen.**

- **R10 Major 2 is fixed for the page as it reads the approval.**
  - A reopened approved report offers no Approve anywhere: not the bar, not the strip, not Approve and share. `onApprove` refuses even if something calls it.
  - Approve again comes back only with something new. Then the strip, the bar, the section note and a danger dialog all say that the corrections made to families' version are not in this draft.
  - The approval's own read is now a state: never "Ready" while it loads or after it fails.
- **R10 Major 1 is fixed, and verified on the deployed candidate.** The preload script is one constant text. Its hash, `sha256-3QJhw2FG7X1PHP6S40P2z7WjFEdPwIn2eQBhW9nD0jM=`, is in the served `script-src`, and the served inline script hashes to exactly that.
- **R10 Minors 1, 2, 3, 4, 5, 7 and 8 are fixed**, all but 7 seen in a capture. Minor 6 is fixed for the public-path list and partly fixed for motion.

**What keeps every score under its bar:**

1. **A new Major, one path R10 Major 2 left open.** The page reads whether the report was approved once, when it opens:
   - the hook sets no refresh;
   - the app's queries do not refetch on focus;
   - the database function overwrites without a check.
   So a page opened before an approval made elsewhere (an admin, a co-teacher, the same teacher on a phone) still says "Ready to approve" and "No family sees any of it until you approve." Its Approve then replaces the approved report behind the first-time dialog, with not a word about what is lost. That is the exact question the lead asked, and the answer is yes, by this path.
2. **The phone bar cannot rise above the draft's top plus 32 px.** On the first phone screen of an approved, rebuilt or refused report, its words and buttons are below the screen, seen in three captures. With "Go to Approve" gone, the first phone screen of a rebuilt report offers no way to Approve.
3. **Words around the new states:**
   - the approved page's advice leads into the loss its dialog then warns about, and the page cannot show what would be lost;
   - "Upload: Will not happen" sits beside "21 min of audio were saved";
   - the approval failure is said four times, with two names for its retry;
   - a date breaks between day and month in the dialog.
4. **Residue:**
   - the pilot rows' actions do not line up;
   - the motion contract's "calm" cell contradicts the code, and the tab line's start is still stale when the active tab moves without resizing;
   - the `_headers` comment names a CSP suite that does not exist;
   - an orphan "password." on sign-in;
   - two retries on the failed Voices page;
   - the carried items (paper mark, round mark, press compression, playhead, reset arrow).

**Why the workspace does not move.** Every category that was 4 in R10 has a new item of the same weight in R11, and Functional carries the new Major. The rubric's integers hide real progress: R10's two worst items for the teacher are gone.

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:**<br>- The approved state is calm and plain (`approved-approve-1280.png` y=503-651).<br>- The danger dialog is ordered: loss first, then what goes out (`replace-dialog-1280.png` y=249-650).<br>- The objectives read in full and start level at 768 (`objectives-768x1024.png` y=814).<br>- The header chip is neutral beside "Rebuilt" (`phone-first-rebuilt-390.png` y=304-332).<br>**Against:**<br>- The dialog breaks its date "1 / Dec 2026" across lines (`replace-dialog-1280.png` y=322-347), and its lower lines wrap about 85 px narrower than its first two.<br>- The approval-failed title leaves "yet" alone on its second line (`approval-failed-1280.png` y=560).<br>- "You about 52-62 % / others about 38-48 %" (`record-jump-1280x2000.png` y=1120) reads as a typo.<br>(new Minor 4) |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:**<br>- "Ready to approve" said once on the first phone screen (`phone-first-390.png`).<br>- "2 to fix · first: accept or delete 1 name suggestion" (`phone-fix-390.png` y=799-822).<br>- "Will try again" with a turning mark and no progress line (`processing-retry-1280.png` y=780).<br>**Against:**<br>- "To change what families see, edit the draft above and approve it again" (`approved-approve-1280.png` y=835) sends the teacher into the loss the dialog then warns about (new Minor 2).<br>- The approval failure is said by the chip, the strip title, the strip sub-line and the section, with "Read it again" and "Try again" for one retry (new Minor 4).<br>- "Show me the first" and "Show me" on one phone screen (new Minor 4). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:**<br>- The dialog's words are fixed when it opens (`dialogFor`, `TeacherLessonReportReview.tsx:310, 340`), so its title and tone do not change while it closes.<br>- `AT_ONCE` holds the new replace line still (`ReportReadiness.tsx:197`).<br>- The shared disclosure's chevron turns only above "off" (`DetailsDisclosure.tsx:52-57`).<br>**Against (carried):**<br>- The shell's `*` colour transition is keyed to the OS only (`index.css:794-806`).<br>- Press compression `motion-safe:active:scale-[0.98]` (`button.tsx:50`).<br>- The tab line's start is still stale on a move without a resize (new Minor 6). |
| Functional completeness | 15 | 4 | 12.0 | **Good:**<br>- `reportReadiness` puts "approved, nothing new" before "to fix" (`lessonWorkspace.ts:1699`), and `onApprove` refuses then (`:336`).<br>- `approval_loading` / `approval_failed` (`:1656-1670`).<br>- `noMonitorReportWhy` (`:647-655`), seen at Microphones (`processing-stopped-1280x1400.png` y=1349).<br>**Against:**<br>- The approval read is never refreshed and the database does not check it: a stale page approves over a newer approval behind the first-time dialog (new Major 1).<br>- "Upload: Will not happen" beside "21 min of audio were saved" (new Minor 3). |
| Navigation and discoverability | 10 | 5 | 10.0 | "See why" is in the bar now (`phone-refused-390.png` y=804). It lands on Approve and share's heading with the house's ring (`ReportReadiness.tsx:44-55`, from code). Back unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | **Good:** the tablet objectives (R10 Minor 1) are seen fixed; the ready bar pins on the first screen at 390 and 768.<br>**Against:** the bar's margin box keeps it below the screen on the approved, rebuilt and refused first screens (new Minor 1, three captures). The refused and fix bars at 768 were not delivered. Safari not measured. |
| Accessibility | 7 | 5 | 7.0 | - The danger dialog opens on "Not yet" (`replace-dialog-390.png` y=621-665, the ring on the safe action).<br>- The bar's state stays a polite live region, sr-only when the button says the rest (`ReportReadiness.tsx:191`).<br>- The landing heading takes `FOCUS` (`:52, 58`).<br>- Every state carries an icon and words, never colour alone. |
| Performance | 5 | 4 | 4.0 | Unchanged: a `structuredClone` of the draft per keystroke (`TeacherLessonReportReview.tsx:282`); the playhead at the top of the workspace. |
| Design consistency | 5 | 4 | 4.0 | **Good:** one `DetailsDisclosure` (`src/components/shared/DetailsDisclosure.tsx`) replaces three builds.<br>**Against:**<br>- It lives outside the kit, beside the kit's own `Disclosure`.<br>- VoiceGroups is still restyled from outside (`voiceGroupsFrame.ts`).<br>- One talk-time figure worded two ways on one page (`lessonMonitor.ts:65` against `LessonRecord.tsx:175`). |
| **Total** | | | **83.4** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | Seen at last at 1280. The list is clean (`list-1280.png`). In the pilot, "Read it here ›" sits at x=912-1002 on a lesson-linked row and at x=1066-1156 on an unlinked one (`monitor-1280.png` y=533, y=609): one action, two places (new Minor 5). |
| Information hierarchy and usability | 15 | 5 | 15.0 | "Read it here" and "Open lesson report" say which page each opens. "took you 6 min to read" (y=597). "Not linked to a lesson: opens here, with everything it supports" (y=623). |
| Animation and interaction (code) | 15 | 4 | 12.0 | The shared disclosure. VoiceGroups' frozen spinner is still another session's (`VoiceGroups.tsx:157`). |
| Functional completeness | 15 | 5 | 15.0 | Unchanged and right: the three privacy sentences behind "Where the audio goes" (`TeacherLessonReports.tsx:131-137`). |
| Navigation and discoverability | 10 | 5 | 10.0 | **R10 Minor 5 is fixed, seen:** "Open lesson report" opens the page titled "Lesson report", in the row and in the open report (`TeacherLessonReports.tsx:183, 241`). The sr-only lesson name is kept. |
| Responsive behaviour | 8 | 4 | 6.4 | 390 promised and not delivered, for the third round. |
| Accessibility | 7 | 5 | 7.0 | Unchanged: links named with their lesson; 44 px targets; `aria-expanded` / `aria-controls` on the shared disclosure. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 4 | 4.0 | Two arrow forms on one row: an icon chevron for "Read it here" and a text "→" for "Open lesson report", both brass (`monitor-1280.png` y=533). |
| **Total** | | | **89.4** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Seen for the first time in R10/R11**, light and dark: the region tiles, the verdict badge and the facts line read well, and nothing glows in dark (`voices-dark-1280.png`).<br>**Against:** Refresh sits at the description's last lines, not the title (y=293-337 against the title at y=170-210; `PageHeader`'s, lead-only). The sidebar's "CLASSES & LESSONS" label is cut under the brand block (y=70-82; the shell's). |
| Information hierarchy and usability | 15 | 5 | 15.0 | The bar is stated before the figures ("at most 2% may be the wrong child", y=669-713). The age is in the header line and in "Last update". Minor: the failed page offers Refresh and Try again for one read (`voices-fail-1280.png` y=263-307, y=380-424; new Minor 8). |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged. |
| Functional completeness | 15 | 5 | 15.0 | The failure names where it broke: "The request did not reach the database: TypeError: Failed to fetch" (`voices-fail-1280.png` y=506), behind "Details for the developer". |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | 390 promised and not delivered. |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 5 | 5.0 | **R10 Minor 7 is fixed:** `VoiceDisclosure` is deleted and Voices uses the one disclosure (`VoiceObservatory.tsx:123, 140`). |
| **Total** | | | **90.4** | |

### Sign-in, reset, claim and the bare address (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Against:**<br>- The pale mark (`signin-390.png` x=82-125, y=25-63).<br>- The reset page's arrow (R9 Minor 8; `ResetPassword.tsx` untouched since `442edf6b`).<br>- "password." alone on its line in the access card at 390 (`signin-390.png` y=757; new Minor 7). |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** the line's last spot is now refreshed on any resize of the strip or the active tab (`UnderlineTabs.tsx:82-97`). A font arriving on sign-in is covered.<br>**Against:**<br>- A move without a resize is not (an earlier tab's count arriving).<br>- `MOTION_SYSTEM.md:80` says the line "jumps" at calm, while the code glides there.<br>- §6 is unchanged.<br>(new Minor 6) |
| Functional completeness | 15 | 5 | 15.0 | **R10 Major 1 is fixed, verified live:**<br>- `curl` of `https://ccd98aa1.happy-class-mate.pages.dev/teacher/dashboard`;<br>- `data-hec-preload="sign-in"`, 561 characters, hashes to `sha256-3QJhw2FG…D0jM=`, which is in the served `content-security-policy-report-only`;<br>- the theme boot (610 characters, `MgfrBZ…`) is in it too;<br>- the file list travels in a `<meta>`;<br>- `preload-sign-in.test.mjs:77-82` holds the pin.<br>**R10 Minor 6b is fixed:** the guard reads `publicPaths.ts` (`StartupGuard.tsx:20-24`), so the consent page sends `/auth?next=…` itself (`OAuthConsent.tsx:31-32`), and `Auth.tsx:77-83` honours it. |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8.0 | Seen at 390. |
| Accessibility | 7 | 4 | 5.6 | R9's reason stands; not re-examined this round. |
| Performance | 5 | 4 | 4.0 | The A41 gates are still missed (`PERFORMANCE_REPORT.md` 6.3). The preload now costs one `<meta>` plus a constant script. |
| Design consistency | 5 | 4 | 4.0 | The shell's round `/favicon.jpg` (`Layout.tsx`). |
| **Total** | | | **89.6** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | The pale mark. Not recaptured. |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged. The loader, offline and error screens are still not captured. |
| Functional completeness | 15 | 5 | 15.0 | The startup guard now uses the one list. A cold, signed-out load of `/feedback`, `/watch/:token` or the consent page is left alone (`StartupGuard.tsx:24, 52-54`). |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | The loader, offline and error screens are unseen at 390. |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | The 60 KB mark. |
| Design consistency | 5 | 5 | 5.0 | One public list for the guard and the sign-out redirect. |
| **Total** | | | **90.4** | |

## 3. R10 findings: status

| R10 finding | State in R11 | Evidence |
|---|---|---|
| Major 1: the preload outside the CSP | **Fixed, verified live** | `preload-sign-in.mjs:46-67` (one constant script, files in a `<meta>`); `_headers:16`; the deployed script hashes to the third pin (§2). Residue: the `_headers` comment still names `scripts/pgtest/csp-headers.test.mjs`, which is not in the tree, and only the preload's hash is tested (new Minor 7). |
| Major 2: the pinned "Approve again" replacing the teacher's corrections | **Fixed for a fresh read, seen; one path left (new Major 1)** | `lessonWorkspace.ts:1699` (approved first), `ReportReadiness.tsx:175` (`noAction`), `TeacherLessonReportReview.tsx:336, 899-904, 1005-1019`. Seen: `approved-approve-1280.png` (no Approve; "Nothing here needs approving") and `replace-dialog-1280/390.png` (danger, the corrections line, "Replace what families see", focus on "Not yet"). The bar's "Approved <date>" with no button is from code: the capture shows only its top edge (new Minor 1). Left open: a page whose approval read is older than an approval made elsewhere (new Major 1). |
| Minor 1: tablet objectives | **Fixed, seen** | `objectives-768x1024.png` y=800-893: "Name six sea animals" and "Gọi tên sáu con vật biển" in full, both boxes at y=814, labels on one line, Met and Remove under them. |
| Minor 2: the refused bar; "2 to fix: … 1 …" | **Fixed, seen** | `phone-refused-390.png` y=804 ("Not approved yet: refused", "See why"); `phone-fix-390.png` y=799-822. Its Try again is cut at the screen's foot (new Minor 1). |
| Minor 3: "In progress" for a waiting retry | **Fixed, seen** | `processing-retry-1280.png`: chip "Transcription: will try again" (y=312), a turning mark (y=780), no progress line. |
| Minor 4: a stop's consequences in warn; the Microphones notice | **Fixed, seen; new residue** | `processing-stopped-1280x1400.png`: "Will not happen" in quiet ink (y=716, 866); "No lesson monitor report is made for this lesson: the recording was stopped." with a dashed circle (y=1349). New: "Upload: Will not happen" beside "21 min of audio were saved" (new Minor 3). |
| Minor 5: pilot "Open report" | **Fixed, seen** | `monitor-1280.png` y=533: "Read it here ›" and "Open lesson report →". New: the actions do not line up across rows (new Minor 5). |
| Minor 6a: motion contract; the FLIP's start | **Partly fixed** | A table row is added (`MOTION_SYSTEM.md:80`), but its "calm" cell says "jumps" against the code. §6 (`:95`) is unchanged. The resize observer (`UnderlineTabs.tsx:84-97`) misses a move without a resize (new Minor 6). |
| Minor 6b: two public-path lists | **Fixed in code** | `StartupGuard.tsx:5, 24`; `public-paths.test.mjs` +5 lines. |
| Minor 7: three disclosure builds | **Fixed in code; seen once** | `DetailsDisclosure.tsx`; `ServerDetails.tsx` is a wrapper; `VoiceDisclosure` is deleted. Seen: `voices-fail-1280.png` (opened), `monitor-1280.png` / `voices-1280.png` (closed). It is outside the kit (C7 asks the lead to move it). |
| Minor 8: "Ready" twice; Approve two ways; the landing ring | **Fixed, seen at 390** | `phone-first-390.png`: "Ready to approve" in the strip only; the bar's one line is Approve (y=788-832). The ring is from code (`ReportReadiness.tsx:52, 58`). Its removal of "Go to Approve" now leaves the rebuilt first screen with no action (new Minor 1). The same duplication remains for "fix" (new Minor 4). |
| R10 craft: the green "Approved" chip beside "Rebuilt" | **Fixed, seen** | `phone-first-rebuilt-390.png` y=304-332 (neutral); `TeacherLessonReportReview.tsx:948`. |
| Process: the lift; the Approve section after a refusal; the Recording jump | **Lift replaced by folds; two states still unseen** | `c7li.ts` folds and tall windows. `refused-approve-1280.png` is not folded (fourth round). `record-jump-1280x2000.png` shows the transcript box and the sidebar to the foot, not "What was recorded" or the page's end. |
| Process: `data-audio-privacy` named as a test hook | **Fixed** | `ProcessingLifecycle.tsx:136-137`. |
| R9 Minor 8: the reset arrow | **Not fixed** | `ResetPassword.tsx` unchanged since `442edf6b`. |
| R5 Minor 8: the playhead | **Not fixed, seen** | "No playhead: nothing is playing or cued. The playhead shows only the recording's real position." (`record-jump-1280x2000.png` y=1075; `SpeakerStrip.tsx:144`): two sentences to explain an absence. |
| R5 Minor 9: the shell strip clipped | **Not fixed, seen** | `phone-first-768.png` x=721-748, y=106: "Leve" cut hard, with no fade, although `SectionTabs.tsx:80-81` draws one when it measures overflow. |
| R5 Minor 13 / 14: the paper mark; the round mark | **Not fixed, seen** | `signin-390.png`; every 1280 capture, top-left. |
| Press compression keyed to the OS | **Not fixed** | `button.tsx:50`. |
| VoiceGroups' saving mark; `recordedLessonState.ts` raw reasons | **Not fixed (other owners)** | Unchanged. |

## 4. New findings, most severe first

No Blocker.

### [Major] 1. A page opened before an approval made elsewhere still says "No family sees any of it", and its Approve replaces that approval behind the first-time dialog

Evidence (from code; no capture can show two sessions):

- **The read happens once.**
  - `useApprovedReport` sets no `refetchOnWindowFocus`, no `refetchInterval` and no realtime (`src/hooks/useLessonReport.ts:130-141`).
  - The app's defaults are `refetchOnWindowFocus: false, staleTime: 60_000` (`src/App.tsx:114-121`).
  - Nothing else refreshes the key while the page is open. `useApproveReport` invalidates it only after this page's own approval (`useLessonReport.ts:193`).
  - The workspace's own approval read (`useLessonWorkspace.ts:171`, the header chip) is a second, separate read with no refresh either.
- **The page decides everything from that one answer:**
  - `approvalRead` / `readiness` (`TeacherLessonReportReview.tsx:296-302`);
  - `onApprove` sets `dialogFor` from the cached `approved.data` and opens at once (`:331-342`);
  - the dialog's title, tone and button come from `dialogFor` (`:1005-1019`).
  - With no approval in the cache, the strip reads "Ready to approve" and "No family sees any of it until you approve." (`lessonWorkspace.ts`, `notYet`). Approve and share says "Nothing reaches a family until you approve." (`TeacherLessonReportReview.tsx:813`). The dialog is "Approve and share this report with families?" with no replace line.
- **The database does not check.** `approve_lesson_report` is `INSERT … ON CONFLICT (session_id) DO UPDATE SET class_part = EXCLUDED.class_part, …, approved_at = now()` (`supabase/migrations/20261125110000_approve_report_refreshes_quiz_text.sql:35-38`). There is no expected-version argument, so the newer approval is overwritten, not refused.

The path, in a sentence:

- the teacher opens the report on the laptop and starts on it;
- the same evening the report is corrected and approved somewhere else: an admin in the office, a co-teacher of the class, or the teacher on their phone;
- the teacher returns to the open laptop tab, finishes the name decisions (the AI's draft asks them again) and presses Approve;
- families' corrected report is replaced by this page's version, which never had those corrections;
- the teacher was told the opposite at every step.

Why it matters:

- The house rule is that nothing reaches a family before a teacher approved it, and a destructive action sits behind a named confirmation. Here the page states something false ("No family sees any of it") and the replacement happens behind the plain dialog.
- The overwritten version is not kept anywhere the page can read, so the loss cannot be undone from the app.
- It is narrower than R10 Major 2 (it needs a second session). But it is the one remaining "yes" to the question R10 Major 2 was about, and C7's own rule ("Whether it was already approved is a fact read like any other") stops at the first read.

Fix:

- **In `onApprove`, read again before the dialog:**
  - `const fresh = await approved.refetch();`
  - if `fresh.data?.approved_at` differs from what the page showed, do not open the dialog. The page re-renders into the right state (approved, or changed with "lost") with a line in the strip: "This report was approved on <date> while this page was open."
  - only then set `dialogFor` from `fresh.data`;
  - a failed refetch is `approval_failed`, as now.
- **In `useApprovedReport`:** `refetchOnWindowFocus: true`, `staleTime: 0`, so a returning teacher sees the truth before pressing anything.
- **Read `approved.isPending`, not `isLoading`,** for "loading". In TanStack Query 5, a read paused while offline is pending but not loading, and is treated as "ok" today.
- **Needs backend (owner):** a `p_expected_approved_at` argument that the function compares with the row's `approved_at`, refusing with a named error when they differ (the same compare-and-set the house uses for `recorded_payment`). Then a stale page cannot overwrite even if a check above is missed.
- **Tests in `lesson-workspace.test.mjs`:** `onApprove` refetches before `setApproveOpen`; the hook's options.

Files: `src/pages/TeacherLessonReportReview.tsx`, `src/hooks/useLessonReport.ts`, `src/lib/lessonWorkspace.ts` (the strip line); backend: a new migration for `approve_lesson_report`.

### [Minor] 1. On the first phone screen the approval bar cannot rise above the draft's top plus 32 px, so an approved, rebuilt or refused report shows no bar words or button

Evidence:

- **`phone-first-390.png` (ready, a 68 px bar):** the bar is pinned at y=775-843. This is correct.
- **`phone-first-approved-390.png`:**
  - "Built from" begins at y=800;
  - the bar's top border is at y=833;
  - its words ("Approved 1 Dec 2026, 21:00") are below the screen.
- **`phone-first-rebuilt-390.png`:**
  - the same: hairline at y=833;
  - neither "Changes not shared yet", the replace line nor "Approve again" is on screen;
  - the strip's only advice is "approve again to share it" (y=581-608), and below `lg` the strip offers no button (`stripApprove` is `hidden lg:block`, `TeacherLessonReportReview.tsx:429-434`).
- **`phone-refused-390.png` and `refused-approve-390.png`:**
  - "Built from" begins at y=737;
  - the bar's top is at y=769;
  - "Try again" begins at y≈834, so about 9 px of it are on screen.
- **The cause:**
  - `ApprovalBar` is a direct child of the draft's `fieldset`, which is `space-y-8` (`TeacherLessonReportReview.tsx:501, 911`), so the bar has `margin-top: 2rem`;
  - a sticky box keeps its margin box inside its containing block, so its border box can never rise above the fieldset's top + 32 px;
  - every observed bar top is that figure: 737 + 32 = 769, and 800 + 33 = 833.
  - The ready bar pins only because it is short enough to sit lower than that line.
- C7 removed "Go to Approve" because "the bar pins … from the first phone screen on" (`:423`). That holds only for the ready state.

Why it matters:

- A teacher who opens a rebuilt report on a phone reads "approve again to share it" and sees no button and no link.
- A teacher who opens an approved report does not see the bar say "Approved".
- After a refusal, the one way on is cut at the screen's edge.
- A short scroll reveals it. But this was R10 Minor 8's whole fix, and the state that matters most for Major 2 (the replace line) is the one hidden.

Fix:

- **Take the bar out of the margin:** `!mt-0` on the bar, with the spacing on Approve and share.
- **Give the bar a containing block that starts higher:** wrap the strip and the fieldset in one `div` and make the bar that wrapper's last child (still `sticky bottom-0`), so it can pin from the strip down. Keep it settling at the draft's end by ending the wrapper after Approve and share.
- **Recapture** `c7li-phone-first-approved`, `c7li-phone-first-rebuilt` and `c7li-phone-refused` at 390 and 768, and check each capture's bar words against its line in `c7li.ts` before handing it over.

Files: `src/pages/TeacherLessonReportReview.tsx`, `src/components/lessonReports/ReportReadiness.tsx`.

### [Minor] 2. The approved page's advice leads into the loss its dialog then warns about, and the page cannot show what would be lost

Evidence:

- **Approve and share in the approved state:** "Nothing here needs approving. To change what families see, edit the draft above and approve it again." (`approved-approve-1280.png` y=835; `TeacherLessonReportReview.tsx:827`). The draft above is the AI's draft, without the corrections.
- **After one edit, the strip's title is "Changed since it was approved: approve again to share the changes"** (`lessonWorkspace.ts`, the `changed` state). In the "lost" case approving shares far more than "the changes": it replaces families' report and drops every earlier correction. Only the sub-line and the dialog say so (`replace-dialog-390.png` behind the dialog, y=690-745).
- **The dialog asserts what it does not know.**
  - "The corrections made to that report are not in this draft, so families will no longer see them." (`approvalSummary`, `lessonWorkspace.ts:1533-1536`) states that corrections exist. A teacher who approved the AI's draft unchanged is told that corrections will go.
  - `lost` is `!approvedHere` (`approvalReplaces`, `:1584-1587`). An approval that went through while its reply was lost (network) sets `approveFailure`, leaves `approvedHere` false, and the refetched approval then reads "lost". The page then warns about corrections that are on the page.
- **No way to see what families see.** The approved report is in `lesson_reports.class_part` / `staff_part` and the child parts. `useApprovedReport` selects only `id, approved_at, review_homework_id, photo_ids` (`useLessonReport.ts:135-136`), and nothing on the page shows it. So the teacher, warned that corrections will go, cannot see which ones to make again.

Why it matters:

- The page points the teacher down the road to a loss, then stops them at the dialog with no way to do the safe thing (re-make the corrections), because it cannot show them.
- The dialog's certainty about "corrections" is a claim the data does not support.

Fix:

- **The approved note:** "Families see the version approved on <date>. To change it, you start again from the AI's draft: the corrections made when it was approved are not on this page."
- **The changed-and-lost title:** "Changed: approving replaces the approved report", keeping "approve again to share the changes" for `kept`.
- **The dialog:** "Any corrections made to that report are not in this draft…" (a conditional, since the page does not know).
- **Add a read-only "What families see" disclosure** under the strip when approved. Read `class_part` and the child parts (a read, no backend change) and render them with the family view's own formatter, or link "Download all children's reports" beside the warning. The teacher can then re-make the corrections before replacing.
- **Keep "needs backend"** (loading the approved version back into the editor) in the ledger.

Files: `src/lib/lessonWorkspace.ts`, `src/pages/TeacherLessonReportReview.tsx`, `src/hooks/useLessonReport.ts`.

### [Minor] 3. A stopped recording says "Upload: Will not happen" while 21 minutes of its audio were saved and are kept

Evidence:

- `processing-stopped-1280x1400.png`:
  - "Recording in class — Stopped — … 21 min of audio were saved." (y=640-666);
  - then "Upload — Will not happen — Nothing is uploaded after the recorder was stopped." (y=716-741);
  - then "Audio: still kept for this lesson." (y=1089).
- The upload step for any `failed` recording is "blocked" whatever was saved (`lessonWorkspace.ts:332-335`). The recorder uploads in chunks while it records, so the saved minutes did reach the server.
- This is the code's doing, not the made-up data's: `saved` is computed from `recordedS` on the line above.

Why it matters: the teacher reads that nothing was uploaded, beside a figure and an audio line that say the opposite. Truth on a step list is the point of the Processing region.

Fix: when `saved` is non-zero, upload is `done`-like with its own words: "Upload — Stopped with the recording — 21 min reached the server; nothing more is uploaded." Keep "Will not happen" for a stop with nothing saved. Add a case to `lesson-workspace.test.mjs`.

Files: `src/lib/lessonWorkspace.ts`.

### [Minor] 4. Words and small craft on the new states

Evidence and fix, one line each:

- **The approval failure is said four times, with two names for one retry:**
  - the header chip "Approval for families: could not be loaded";
  - the strip title "Whether this report was already approved could not be read, so it cannot be approved yet";
  - its sub-line "Whether families already see a version of this report could not be read.";
  - the section's paragraph;
  - "Read it again" on the strip and section, "Try again" on the bar (`approval-failed-1280.png` y=373, 533-594).
  - "yet" is alone on the title's second line (y=560).
  - **Fix:** a short title ("Could not check whether this report was approved"), a sub-line saying what is safe ("Approve waits until it can check; nothing was sent."), one verb ("read"), and one label for the retry everywhere.
- **The dialog breaks the date between day and month** ("approved on 1 / Dec 2026, 21:00", `replace-dialog-1280.png` y=322-347), and lines 3-7 wrap at about x=755 against x=838 for lines 1-2.
  - **Fix:** `whitespace-nowrap` on the date (or non-breaking spaces in `hanoiDateTime`); one `max-w-prose` for the whole description.
- **"Show me the first" (strip) and "Show me" (bar) on the same first phone screen** (`phone-fix-390.png` y=574, y=810), the same duplication R10 Minor 8 removed for Approve.
  - **Fix:** below `lg`, drop the strip's link while the bar pins, as was done for Approve.
- **"Families see the report approved on …, not this draft: approving again replaces it, and the corrections made to it are not in this draft."** says "this draft" twice (`phone-first-rebuilt-390.png` y=676-745).
  - **Fix:** "Families see the version approved on <date>. Approving again replaces it with this draft, which does not have the corrections made then."
- **One talk-time figure worded two ways on one page:**
  - "You about 52-62 % / others about 38-48 % of speaking time" (`lessonMonitor.ts:65`, `record-jump-1280x2000.png` y=1120);
  - "Teacher about …, others about … % of speaking time." (`LessonRecord.tsx:175`).
  - **Fix:** one sentence, from one function: "You: about 52-62 % of speaking time; others: about 38-48 %."

### [Minor] 5. Pilot rows: the same action at two places, and two arrow forms

Evidence: `monitor-1280.png`:

- the linked row's "Read it here ›" is at x=912-1002, beside "Open lesson report →" (x=1030-1168, y=533);
- the unlinked row's "Read it here ›" is at x=1066-1156 (y=609);
- the chevron is an icon, the arrow is a text glyph, both brass.

Why it matters: the eye scanning down the list for "read it" finds it in two columns.

Fix: put "Open lesson report →" on its own line under the row's date (it is a second destination, not a second column), so "Read it here ›" is at the right edge on every row. Or reserve its column on every row. Use one arrow form for "goes somewhere else" across the pair.

File: `src/pages/TeacherLessonReports.tsx`.

### [Minor] 6. The motion contract's new row contradicts the code; the tab line's start is still stale on a move

(motion judged from code, not seen)

- **`MOTION_SYSTEM.md:80`, the `UnderlineTabs` row:**
  - its **calm** cell reads "jumps (motion level Off, or a device asking for reduced motion: `useMotionLocked`)";
  - the code glides at calm: `still = level === "off" || locked` (`UnderlineTabs.tsx:53`);
  - §6 still says "framer-motion 12 is the only motion library" (`:95`) with no word that Web Animations carries this line and Auth's form fade (`Auth.tsx`), which has no row.
  - **Fix:** calm "slides (same)", off "jumps"; a row for Auth's fade (opacity, `tab`, never on first paint or at off); one line in §6 that Web Animations is allowed for these two, on the same tokens.
- **The resize observer** (`UnderlineTabs.tsx:84-97`) refreshes the spot when the strip or the active tab changes size. The strip is a full-width flex (`:140-142`).
  - When an earlier tab grows, the active tab moves without either resizing, and nothing fires. In the workspace, "Noticed" gains its count after its read while "Processing" is active.
  - The next glide starts that many pixels off.
  - **Fix:** in the layout effect, measure the previously active trigger's current box (Radix keeps every trigger mounted: keep its `value`, `querySelector` its trigger) instead of a remembered number. Then the observer can go.

### [Minor] 7. CSP: the `_headers` comment names a suite that does not exist, and only one of four hashes is held by a test

Evidence:

- `public/_headers:11` says "scripts/pgtest/csp-headers.test.mjs fails if that script changes and this hash does not" for the handler hash. `scripts/pgtest/` has no such file (R10 said so; still true).
- `preload-sign-in.test.mjs:77-82` holds the preload's pin only.
- The theme boot's two hashes (LF, CRLF) and the `onerror` handler's are held by nothing.

Why it matters: the next inline script, or an edit to the theme boot, repeats R10 Major 1 silently. The comment tells the next person a test protects them.

Fix: write `csp-headers.test.mjs`. Build (or read a fixture of) `dist/index.html`, hash every inline `<script>` (LF and CRLF), and assert each is in `script-src`. Assert the handler's hash against `HomeworkPdfDownload.tsx`'s attribute. Or re-point the comment to the suites that exist.

Files: `public/_headers`, `scripts/pgtest/`.

### [Minor] 8. Two small items: sign-in's orphan, Voices' two retries

- **Sign-in at 390:** "password." stands alone on its line in the access card (`signin-390.png` y=738-757; `Auth.tsx:520-521`, copy `card.bodyLogin`).
  - **Fix:** `text-pretty` on the card's body span, as the lesson report's dialog lines have.
- **Voices, failed:** Refresh in the header (y=263-307) and Try again in the error (y=380-424) both re-read the same overview (`voices-fail-1280.png`).
  - **Fix:** while `isError`, the header's Refresh is hidden or disabled, so the error's Try again is the one way on (`VoiceObservatory.tsx`).

### Process notes (not scored)

- **Captures:**
  - Check each image against its one-line promise in `c7li.ts` before handing it over. `refused-approve-1280.png` is not folded. The approved and rebuilt phone captures do not show the bar. That is a product issue (Minor 1), but the capture was handed over as proof of the opposite.
  - `record-jump-1280x2000.png` needs a taller window, or the fold, to reach "What was recorded".
  - Deliver the 390 captures of the list, the pilot and Voices, `c7li-monitor-privacy`, and the 768 refused and fix bars.
- **`DetailsDisclosure`** is a kit primitive living in `src/components/shared/`. Moving it into `@/components/aurelia` is the lead's (C7 asks for it).
- **For the TEACHER reviewer (from code):** the Toaster's `mobileOffset={{ bottom: 72 }}` (`sonner.tsx:20-23`) spans the phone's width. On the lesson report page the classroom-tools tab rises above the pinned bar to about y=703-758 at 390 (`phone-first-390.png`), so a toast there (after Build or Approve) covers the tab while it shows.

## 5. What would raise each score to its bar

### Lesson workspace: 83.4 → 95

1. **Functional (4 → 5):** Major 1 (refetch before the dialog, refetch on focus; the backend check to follow); Minor 3.
2. **Hierarchy (4 → 5):** Minor 2 (the advice, the title, a view of what families see); Minor 4's repetition and duplicate controls.
3. **Responsive (4 → 5):** Minor 1, recaptured at 390 and 768; one check on a real iPhone.
4. **Craft (4 → 5):** Minor 4's date, measure, orphan and talk-time sentence; the playhead's sentence (R5 Minor 8).
5. **Animation (4 → 5):**
   - the shell's `*` colour transition and press compression keyed to `useMotionLevel()`;
   - Minor 6's tab-line start;
   - "Saving…" in words in VoiceGroups (its owner).
6. **Performance (4 → 5):** the playhead in a small store; edits without a whole-draft `structuredClone`.
7. **Consistency (4 → 5):** `DetailsDisclosure` into the kit; VoiceGroups changed by its owner and `voiceGroupsFrame.ts` deleted; one talk-time sentence.
8. **Seen at last:** the Approve section after a refusal, and the Recording region's end.

### Lesson reports list and pilot: 89.4 → 90

1. Minor 5 (one place for each action, one arrow form).
2. The 390 captures of the list and the pilot.

### Voices: 90.4 → 95

1. Capture at 390.
2. Align Refresh with the title (a `PageHeader` option, lead-only).
3. Minor 8's single retry.
4. The sidebar's cut section label (the shell's).

### Sign-in, reset, claim: 89.6 → 92

1. Minor 6 (the contract's calm cell and §6, the tab line's start).
2. Minor 8's orphan.
3. R9 Minor 8 (the reset arrow).
4. Performance: meet A41's gates.
5. The mark as an inline vector (the owner's logo), and the same mark in the shell.
6. Minor 7 (the CSP suite) belongs here too: it is what keeps Major 1 fixed.

### System screens and feedback: 90.4 → 92

1. The mark.
2. Capture the loader, offline and error screens at 390 and 1280, light and dark.

## 6. Genuinely good: keep it

- **"Nothing new" is a state, decided first.** An approved report with nothing new on the page is "approved" before anything the AI's draft asks again, and every Approve on the page (and `onApprove` itself) honours it. The fix is in the decision, not in hidden buttons.
- **The replace dialog.**
  - It changes tone and title only when something is lost.
  - It says the loss before the routine lines.
  - It names its button for what it does, and opens on the safe action.
  - Its words are fixed when it opens, so a success cannot rewrite it while it closes.
- **The approval read as a state.** Never "Ready" while unknown; an approval in hand beats a failed refetch.
- **`noMonitorReportWhy`.** The notices stop talking about who may open a report that will never exist.
- **"Will try again" and "Waiting"** with no fake progress line.
- **The CSP fix.** A constant script with its files in a `<meta>` keeps the hash stable across builds instead of rewriting `_headers` per build, and it holds on the deployed site.
- **The fold-based captures.** No lift, no dragged sidebar. The method is sound; it needs checking against its promises.

## 7. What I could not judge

- **Two sessions at once:** Major 1 is from code and the migration. I did not reproduce it.
- **The Approve section after a refusal:** not on screen at either width; from code.
- **The bar in the approved and rebuilt states:** its words are below every capture (Minor 1). What it would say is from code.
- **"What was recorded" and the Recording region's end:** not reached by the 2000 px capture.
- **The list, the pilot and Voices at 390; the pilot's privacy line opened; the 768 refused and fix bars:** not delivered.
- **Reset, claim, feedback, the loader / offline / error screens:** not recaptured; R9 and R8 judgments stand.
- **A real iPhone:** every capture is Chromium.
- **Motion:** from code only.
- **CSP reports:** I verified the served header against the served script's hash. I did not read `/csp-report`'s logs.
- **Suites, type-check, lint, performance figures:** not run (read-only brief); the suites' assertions were read, not executed.
