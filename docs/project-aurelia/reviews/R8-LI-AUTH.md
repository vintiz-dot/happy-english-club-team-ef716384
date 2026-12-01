# R8-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 8 (after corrective round C4)

Reviewer: independent and read-only. I built none of this and wrote none of the earlier reviews. I read the code at HEAD `7fa2d612` (main; code `b1a6ee8e`, deployed as abdbffd0) in the `aurelia-cont` worktree. The commits in scope:

- `b40bf7ec`: merge of `aurelia/c4-li` (27 files, +1014 / -179; 14 commits from `7839346d` to `3943bc4f`).
- `50dafda4`: the lead's bare-address change (`pages/Index.tsx` now imports only the sign-in redirect; the old hubs move, unrouted, to `pages/legacyHubs.tsx`).
- `4d6966a4`: the lead's staff-menu scroll (R7 Minor 9).
- `e2a7d72f`: the lead's launcher fix (the classroom-tools tab comes back when the window widens).
- `46cd7747` / `e6f7aa97` (C4 ADM): a short `StatusBadge` label never wraps inside its pill. It reaches the Voices badges.

I diffed every LI file against `1bc496e1` (the R7 checkpoint). **Motion was judged from the code, not seen.** The captures force reduced motion and are one viewport tall; the 390 px shots use a phone frame. Under the read-only brief I ran no suite, type-check or preview.

### What the captures show and do not show

I checked every R8 capture by MD5 and looked at each one I rely on.

- **`li/c4li-report-problems-1280.png` = `li/c4li-report-1280.png`, byte for byte** (`52d2bddd…`). The preview's problems screen (`screens/c4li.ts:50, 84`) loads a draft with an undecided name suggestion and an empty quiz, and does not scroll. Its first 1280 viewport is pixel-identical to the ready draft's. This is evidence, not only a gap: nothing in the first screen says there are two things to fix (Major 1).
- **The Report region is seen for the first time** (`c4li-report-1280`, `c4li-report-390`), with the approve dialog busy and refused, the page after a refusal at 390, and the class list failed (browser-pane capture, `c4li-classlist-failed-1280-pane.jpg`, sidebar collapsed).
- **`c4li-record-failed-1280.png` is shifted**: blank paper over the top 467 px, and the whole shell (sidebar included) starts at y=467. The preview scrolls with `scrollIntoView` (`screens/c4li.ts:140-144`); the other scrolled captures (`classlist-failed`, `approve-failed-page`) are not shifted. I treat it as a capture artefact. The lead should still check it, because the page's own `jumpTo` also uses `scrollIntoView` (`TeacherLessonReportReview.tsx:315`). Only the alert's top is visible (y=785-900); R6 Minor 4's source line is below it, still unseen.
- **`c4li-reset-signedout-390.png`** shows the plain reset form, not the signed-out notice. The builder explains why (`useAuth.tsx:52-56` sends the app to sign-in on SIGNED_OUT, so the notice cannot be reached). See Minor 9.
- **Not recaptured in R8**: the reports list, the pilot reader (whose privacy box was rewritten), Voices at 390, sign-in, claim, not-found, and any dark mode. For those, R7's captures and judgments stand, and C4's changes there are judged from code.

## 1. Verdict

- Lesson workspace (`/teacher/lesson-report/:id`): **79/100 - NEEDS REFINEMENT** (R7 81, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **82/100 - NEEDS REFINEMENT** (R7 75, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **83.4/100 - NEEDS REFINEMENT** (R7 82, bar 95)
- Sign-in, reset, claim (and the bare address): **88.6/100 - NEEDS REFINEMENT** (R7 89.6, bar 92)
- System screens and the public feedback form: **88.4/100 - NEEDS REFINEMENT** (R7 86, bar 92)

C4 did what its status file says, with three exceptions, and much of it is now seen:

- **R7 Major 1 is fixed in code.** `MONITOR_PRIVACY` (`src/lib/lessonMonitor.ts:29-34`) states only facts AGENTS.md records: Oracle VM, within minutes, Groq and Cloudflare, deletion 3 hours after the report, the Lark hold and the left-out-file wait. The report window is said only as read. There is no laptop, no overnight and no fixed 30 days left in Aurelia's own files.
- **The approve dialog says "Approving…" in words, with a still hourglass and no spinner, seen** (`c4li-approve-busy-1280.png` x=693-838, y=528-571). A refusal stays in the dialog in house words (`c4li-approve-failed-1280.png` y=453-570). A rendered jsdom case now holds this, replacing the source regex that passed while the dialog spun (R7 Minor 12 is genuinely fixed).
- **A failed class list is a failure with Try again, seen** (`c4li-classlist-failed-1280-pane.jpg`). "Ready to approve" is said only with the class list in hand.
- **The reset account change and the failed link are finally seen**, and both are good (`c4li-reset-switch-390.png`, `c4li-reset-failedlink-390.png`).
- **Voices no longer says green "Meets the bar" on 80-hour-old figures**, seen (`c4li-voices-stale-1280.png` x=803-1216, y=797-826). The staff menu keeps "Voices" in view (y=691-735).
- **The classroom-tools button is now an edge tab**, sitting in the gutter on a phone (`c4li-report-390.png` x=423-455, y=772-828). In code it lifts itself above a sticky bottom bar (`ClassroomToolsLauncher.tsx:172-217`).

The three exceptions, and what keeps every score under its bar:

1. **A new Major on hierarchy, now visible.** The flagship's default region opens on two staff-only setup tools. The draft's status, the count to fix and Approve all start below the first screen at 1280 and at 390, and the problems state is pixel-identical to the ready state. On a phone, the first control is a full-width Rebuild. C4's "count near the top" is at the top of the draft, not of the region.
2. **A Major on truth that C4's sweep missed.** On both lesson pages, the voice-groups intro still says the teacher's answers "teach the laptop each child's voice". On the pilot page this sits directly under the new box saying the monitor runs on a cloud server. It is another session's file, so I report it and do not score it as Aurelia's.
3. **Smaller residue:**
   - the privacy line's audio sentence drops AGENTS' "no report, the audio stays", and is shown for every recording;
   - after a refusal, the page shows a green "Ready to approve" twice;
   - a raw `switch_off` code in a teacher's sentence;
   - Voices' Privacy region describes the database as it was before `20261130210000`;
   - a Back-button trap at the bare address;
   - carried items (the pale mark, press compression, playhead isolation, the shell strip's clip).

The workspace's score falls 2 points, and this is not a regression. The Report region was rated 4 for hierarchy from code in R7. Seen at last, its first screen does not serve the task, so it is rated 3. The list rises 7 (R7 Major 1 and Minor 10). Sign-in falls 1, because the bare address is in scope for the first time and has a Back trap.

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:**<br>- Seen at last: hairline sections, labels above fields, one filled button. In `c4li-report-1280.png`, "Take photo" is outline at y≈895, and Rebuild in the header is outline (x=1055-1167, y=343-387).<br>- The busy dialog is calm and worded (`c4li-approve-busy-1280.png`).<br>**Against:**<br>- The dialog's first line leaves "part." alone on a line (`c4li-approve-failed-1280.png` y=336; also in the busy capture, y=403).<br>- The phone bar's hairline stops 16 px short of each edge (`c4li-approve-failed-page-390.png` y=586, x=81-439).<br>- Two "Staff only" chips stack under the first two headings of the first screen (`c4li-report-1280.png` y=536-562, y=707-733). |
| Information hierarchy and usability | 15 | 3 | 9.0 | **Against (Major 1):**<br>- The ready and problems states have byte-identical first screens.<br>- The draft, the count to fix and Approve begin after "What this lesson covered" and "Lesson photos" (`TeacherLessonReportReview.tsx:326-335` before `:377-391`).<br>- On a phone, the first control is a full-width Rebuild (`c4li-report-390.png` y=357-400).<br>- After a refusal, "Ready to approve" is said twice beside the failure (Minor 2).<br>**Good:** the approve dialog counts what goes out from `buildApproval`'s own arguments (`:283-299`; seen: "Parts go out for 4 children; 1 child is left out."). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:**<br>- No spinner in the confirm dialog (`ConfirmDestructiveDialog.tsx:113-127`) or in the download (`ClassReportDownload.tsx:396-402`).<br>- `jumpTo` is smooth only at "full" (`:315`).<br>**Against:**<br>- In the workspace, VoiceGroups' spinner is frozen from outside, so a broken-circle glyph stands still as the "Saving" mark (`LessonWorkspace.tsx:86`; `VoiceGroups.tsx:122`).<br>- Press compression is still `motion-safe` only (`button.tsx:50`); it honours the OS setting, not the app's Off. |
| Functional completeness | 15 | 4 | 12.0 | **Good:**<br>- R7 Minors 3 and 6 are fixed: the class list state is four-valued (`:221-225`), and a failed book read is an `ErrorState` (`LessonPlanPicker.tsx:120-126`).<br>- A refusal stays in the dialog (seen).<br>**Against:**<br>- The audio sentence omits a condition AGENTS states, and is shown for every recording (Minor 1).<br>- The Recording region prints a raw code and words absence as permission (Minor 4).<br>- The page's own voice-groups intro contradicts its privacy line (Major 2; another session's file). |
| Navigation and discoverability | 10 | 5 | 10.0 | **Good:**<br>- "Show me the first" (desktop) and "Show me" (phone) land on a field, never on the quiz's switch (`:302-317`).<br>- The tabs and the header share `workspaceRegionOf`. |
| Responsive behaviour | 8 | 4 | 6.4 | **Good:**<br>- The tools tab now sits in the gutter, not on content (`c4li-report-390.png` x=423-455).<br>- In code it lifts above the sticky bar.<br>**Against:**<br>- The shell strip is still clipped with no fade ("Lesson monitor" and a cut letter at x=440, y=78-120).<br>- Rebuild is the first, full-width control.<br>- The bar's hairline is short (Minor 5). |
| Accessibility | 7 | 4 | 5.6 | **Good:**<br>- Every spoken name now starts with its visible label and names its child or item (`:396-411, 536-543, 567-575, 959-982`).<br>- The busy button is named by its words, with a polite status line (`ConfirmDestructiveDialog.tsx:121-129`).<br>**Against:**<br>- After a refusal, focus is on the dialog itself, not on the safe action (Minor 3).<br>- The per-line Play buttons in VoiceGroups are still text-height (`VoiceGroups.tsx:95-98`; not covered by the frame). |
| Performance | 5 | 4 | 4.0 | Unchanged:<br>- The playhead position lives at the top of the workspace.<br>- Every keystroke `structuredClone`s the draft (`:228`). |
| Design consistency | 5 | 4 | 4.0 | **Good:**<br>- One download wording (`downloadBusyLabel`).<br>- `ConfirmDialog` is an alias for the confirm component.<br>**Against:** Aurelia's own `VOICE_GROUPS_FRAME` restyles another component from outside, and it grew: descendant selectors now also override sizes and animation (`LessonWorkspace.tsx:80-87`). (The Lark card's raw `AlertDialog` is another session's and is not scored.) |
| **Total** | | | **79.0** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** in code, the pilot's last two bordered cards are now `Section`s with loading and failed states (`TeacherLessonReports.tsx:470-539`).<br>**Against:** neither page was recaptured, so R7's captures are the last seen. |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:** on a phone, the list's description is one line (`TeacherClassReports.tsx:229-240`; not seen).<br>**Against:** the pilot's privacy box grew from two lines to three paragraphs, about 100 words, above the reports (`TeacherLessonReports.tsx:81-90`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** the list's download has a still hourglass and the editor's words (`ClassReportDownload.tsx:396-402`).<br>**Against:** in the pilot reader, VoiceGroups is unframed, so its bare `animate-spin` spins even under the OS reduced-motion request (`VoiceGroups.tsx:122`, used at `TeacherLessonReports.tsx:264`). |
| Functional completeness | 15 | 4 | 12.0 | **Good:**<br>- R7 Major 1 is fixed in code: one wording; the report days only as read (`useMonitorReportDays`, a disclosed new read of a row teachers may read, `20261117090000:894-896`); "Stop the pilot" and the empty list are reworded.<br>- Failures are in house words with Details.<br>**Against:** the voice-groups intro on the same page says "teach the laptop" (Major 2). |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged and strong. |
| Responsive behaviour | 8 | 4 | 6.4 | Not recaptured. The phone description fix is in code only. |
| Accessibility | 7 | 4 | 5.6 | **Good:**<br>- Each row's download is named with its lesson (`TeacherClassReports.tsx:182, 208`).<br>- Errors are `role="alert"`.<br>**Against:** the pilot's VoiceGroups keeps a 36 px select (`VoiceGroups.tsx:130`). |
| Performance | 5 | 4 | 4.0 | One small new read, cached for 5 minutes. |
| Design consistency | 5 | 4 | 4.0 | **Good:** the retention period has one source, and the download one wording.<br>**Against:** the pilot keeps shadcn `Button` / `Input`. |
| **Total** | | | **82.0** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** the Privacy tile now fits ("No figures", x=1081-1159, y=618-657).<br>**Against:**<br>- The Enrolment tile still wraps: "Partly out of / date" (`c4li-voices-stale-1280.png` x=613-703, y=630-668).<br>- Two small-text paragraphs still stack above the tiles (y=352-412 and y=465-547). |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Against:**<br>- The figures' age is said four times, in two units: "Out of date: 80 hours old" (y=318-344), "older than 36 hours" (y=352), "published 3 days ago" (y=811), and the facts line (y=893) (Minor 7).<br>- At 390 the page was not recaptured. |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged: the charts grow in place through `chartTheme().animationProps`, by motion level. |
| Functional completeness | 15 | 4 | 12.0 | **Good:** R7 Minor 8 is fixed and seen: "Met the bar on 28 Nov 2026", neutral with a clock, with the age beside it (`voiceAdmin.ts` `reliabilityVerdict`).<br>**Against:** the Privacy region's "What the database accepts" describes the check as it was before `20261130210000` (Minor 8). |
| Navigation and discoverability | 10 | 5 | 10.0 | The active entry is visible above the profile footer (y=691-735; `Layout.tsx`, `4d6966a4`). Each "Back to the regions" is named. |
| Responsive behaviour | 8 | 4 | 6.4 | Not recaptured at 390 (R7: Refresh was the first phone control, and the verdict was below the first viewport). |
| Accessibility | 7 | 5 | 7.0 | R7's "six identical links" is fixed (`VoiceSectionLinks.tsx:39-45`). The tile icon sits on the first line, and the verdict is never colour alone. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 4 | 4.0 | "Details for the developer" is still a bare `<details>`. |
| **Total** | | | **83.4** | |

### Sign-in, reset, claim and the bare address (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** the failed link is a calm, single-purpose screen (`c4li-reset-failedlink-390.png`).<br>**Against:** the mark is still the pale 60,544-byte PNG (`public/images/hec-mark-gold.png`; x=82-125, y=25-63 in every reset capture). |
| Information hierarchy and usability | 15 | 5 | 15.0 | **Good:**<br>- The account change is said first, in EN/VI, and the passwords are cleared (`c4li-reset-switch-390.png` y=265-414).<br>- The failed link has one filled action (y=408-476). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Against:** press compression is still the shared Button's `motion-safe:active:scale-[0.98]` (`button.tsx:50`). |
| Functional completeness | 15 | 5 | 15.0 | **Good:** the switch and the failed link are proven on screen.<br>**Against:** the signed-out notice is unreachable, though safe: nothing is sent (Minor 9). |
| Navigation and discoverability | 10 | 4 | 8.0 | **Against:**<br>- At the bare address, Back from sign-in returns to `/`, which pushes sign-in again (`Index.tsx:34`) (Minor 9).<br>- The failed link's way to the access card does not look like a link (Minor 10). |
| Responsive behaviour | 8 | 5 | 8.0 | At 390 the switch notice pushes Update password just below the first screen (y=822). That is right for a state that asks the person to check first. |
| Accessibility | 7 | 4 | 5.6 | The notices are `role="alert"`. Nothing exceptional. |
| Performance | 5 | 5 | 5.0 | `50dafda4`: a signed-out visit to `/` no longer downloads about 110 modules and 1.8 MB; `Layout` loads only for the role-less note (`Index.tsx:23-26`). The 60 KB mark remains. |
| Design consistency | 5 | 4 | 4.0 | The shell still draws `/favicon.jpg` as a round green disc (`c4li-report-1280.png` x=12-46, y=18-52). |
| **Total** | | | **88.6** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | Five outline stars and four outlined choices, nothing chosen, Send the one filled control (`feedback-390.png` y=252-289, y=624-683, y=765-832). The mark is pale. |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged and good. "(optional)" now says what the rating is (y=193-232). |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged. The loader, offline and error screens are still not captured. |
| Functional completeness | 15 | 5 | 15.0 | **Good:**<br>- Both checks run first, and every problem is listed in one alert (`ReceptionFeedback.tsx:88-94, 251-260`).<br>- The insert is unchanged. |
| Navigation and discoverability | 10 | 4 | 8.0 | Unchanged from R6. |
| Responsive behaviour | 8 | 4 | 6.4 | **Against:** Send's reasons appear below the fold, behind the sticky Send (Minor 11). |
| Accessibility | 7 | 5 | 7.0 | **Good:**<br>- The rating is five native radios named "3 stars, 3 sao", with a `:has(:focus-visible)` ring (`:166-178`).<br>- `aria-invalid` and `aria-describedby` on both fields.<br>- Focus goes to the thank-you. |
| Performance | 5 | 4 | 4.0 | The 60 KB mark. |
| Design consistency | 5 | 5 | 5.0 | The form's two single choices are now built one way (R7's "against" is gone). |
| **Total** | | | **88.4** | |

## 3. R7 findings: status

| R7 finding | State in R8 | Evidence |
|---|---|---|
| Major 1: the pilot's privacy line is untrue | **Fixed in code; not seen** | `lessonMonitor.ts:29-45`; `TeacherLessonReports.tsx:81-90, 515-517`; `ProcessingLifecycle.tsx:104-111`. Every sentence matches AGENTS.md. Residue: Minor 1 (a dropped condition), and Major 2 (the "laptop" sentence beside it, in another file). The owner has not yet confirmed the wording (HANDOFF open decision 5 still reads "Not touched"). |
| Minor 1: the dialog spins and hides "Approving…" | **Fixed, seen** | `c4li-approve-busy-1280.png` x=693-838, y=528-571; `ConfirmDestructiveDialog.tsx:113-129`. Residue: Minor 3 (focus after a refusal). |
| Minor 2: the assistant button over the approval bar | **Fixed in code (shell); not seen pinned** | The launcher measures sticky bottom bars and lifts above them (`ClassroomToolsLauncher.tsx:181-197`). At 390 it is now a gutter tab (`c4li-report-390.png`). No capture shows the bar pinned. |
| Minor 3: "Ready to approve" beside a disabled Approve | **Fixed, seen in part** | `TeacherLessonReportReview.tsx:221-225, 501-510, 716-740, 757-771`; `c4li-classlist-failed-1280-pane.jpg`. The loading state is not captured. A different "Ready" problem is new (Minor 2). |
| Minor 4: several filled primaries | **Fixed, partly seen** | "Take photo" and "Add" are outline; an accepted suggestion is a pressed outline. Rebuild is outline (`c4li-report-1280.png`). |
| Minor 5: labels and names disagree | **Fixed in code** | Every `aria-label` starts with its visible label and names its child or item. |
| Minor 6: a failed book read says "not set" | **Fixed in code; not seen** | `LessonPlanPicker.tsx:36-43, 120-126`. |
| Minor 7: the Lark card is off the system (another session's) | **Not fixed** | `LarkLeftOutFiles.tsx` has no commit since R7. |
| Minor 8: Voices says "Meets the bar" on stale figures | **Fixed, seen; tile wrap remains** | `c4li-voices-stale-1280.png` y=797-826. Enrolment still wraps (Minor 7). |
| Minor 9: the sidebar hides the active entry | **Fixed, seen** | `c4li-voices-stale-1280.png` y=691-735; `Layout.tsx` effect (`4d6966a4`). |
| Minor 10: the list's download spins and toasts raw | **Fixed in code; not seen** | `ClassReportDownload.tsx:336-407`. |
| Minor 11: the feedback rating is toggles; one error per Send | **Fixed; stars seen** | `feedback-390.png` y=252-289; `ReceptionFeedback.tsx:88-94, 160-180`. The alert is not seen (Minor 11 new). |
| Minor 12: a green case asserts what the screen does not do | **Fixed** | A rendered jsdom case of the real dialog that fails on the C3 dialog (`lesson-workspace.test.mjs`, `f656b7e4`); the editor is rendered with the class list failed / loading / read (`lesson-report-navigation.test.mjs`). I did not run them. |
| R6 Minor 9: the assistant button over content | **Fixed, seen (shell)** | The gutter tab in every R8 capture. |
| R6 Minor 12: VoiceGroups at 36 px, spinning | **Partly fixed** | In the workspace, the select and the span Plays reach 44 px and the spinner freezes, through outside selectors (`LessonWorkspace.tsx:84-86`). Still open: the per-line Plays (`VoiceGroups.tsx:95-98`), and all of it in the pilot reader (`TeacherLessonReports.tsx:264`). |
| R5 Minor 7 (rest): the strip's triple statement | **Fixed in code; not seen** | `SpeakerStrip.tsx:125-131`. |
| R5 Minor 8 (rest): the playhead redraws the workspace | **Not fixed** | Needs the lead 6. |
| R5 Minor 9 (rest): the shell strip clipped with no fade | **Not fixed** | `c4li-report-390.png` y=78-120. |
| R5 Minor 13: the paper mark | **Not fixed** | Same 60,544-byte PNG; no vector exists (Needs the lead 6). |
| R5 Minor 14 (rest): the shell's round mark | **Not fixed** | `c4li-report-1280.png` top-left. |
| R5 Minor 17 (rest): the VoiceGroups frame | **Not fixed, grown** | `LessonWorkspace.tsx:80-87` (see Minor 6). |
| R7 "raise" items | **Partly done** | Done: the failed link and the account change are captured; the list's phone line; the pilot's Sections; named "Back" links; the Refresh icon. Not done: the problem count is "near the top" of the draft, not of the region (Major 1). |

## 4. New findings, most severe first

No Blocker.

### [Major] 1. The Report region's first screen does not say whether the report is ready, or what is left to fix

Evidence:

- `c4li-report-problems-1280.png` and `c4li-report-1280.png` are byte-identical (MD5 `52d2bddd…`). One is a draft with two problems; the other is ready. The teacher's first screen is the same in both.
- What that screen shows, in `c4li-report-1280.png`, y=499-900:
  - "What this lesson covered", with a Staff only chip and an empty line, "No course book lessons have been added yet.", which has no next step;
  - "Lesson photos", with a Staff only chip and the upload form.
- In code, the draft, its AI label, the count to fix and Approve all come after those two sections. The order is `TeacherLessonReportReview.tsx:326-335`, then the draft fieldset at `:377`. The new desktop count (`:382-391`) is at the top of the *draft*, not of the region, so it is below the fold too.
- At 390, the first control under the header is a full-width "Rebuild" (`c4li-report-390.png` y=357-400; `:805-815`). Rebuild is the action that discards the teacher's edits, though it asks first. The draft and the approval bar (sticky inside the fieldset, `:749`) are not on the first screen either.

Why it matters:

- This is the flagship page's default region. The teacher opens it to check an AI draft and approve it.
- The brief's first test is whether the page answers the role's question first. "Is this ready, and what must I fix?" is answered nowhere on the first screen.
- The phone's most prominent control is the least wanted one.

Fix (`src/pages/TeacherLessonReportReview.tsx`):

- **When a draft exists**, put a one-line status at the top of the Report region, above "What this lesson covered". It holds:
  - the AI label;
  - "Ready to approve" or "N things to fix", with "Show me the first";
  - on desktop, the Approve button.
- **Then the draft. Move "What this lesson covered" and "Lesson photos" after it**, or under a "Lesson set-up (staff only)" disclosure that opens by itself when there is no draft. With no draft, the current order stays: photos come before Build.
- **On a phone, Rebuild stays in the header but becomes a compact outline button** (`w-auto`, not full width, or an overflow item), so the first full-width control is the region's own task.
- **Give the plan picker's empty line an owner and a step**: "The school has not added this book's lessons yet; the report is built from the lesson itself."
- **Recapture** `c4li-report-problems` at 1280 and 390. Its first screen must differ from `c4li-report`.

### [Major] 2. The voice-groups intro says the teacher's answers teach "the laptop" each child's voice; the same pages now say the monitor runs on a cloud server (another session's file)

Evidence:

- `src/lib/lessonMonitorVoices.ts:35` (`VOICE_WORDING.intro`): "Your answers also teach the laptop each child's voice (only children whose parents agreed to voiceprints)." It is rendered at `VoiceGroups.tsx:53`, on both pages:
  - the workspace's "Who spoke" region;
  - the pilot reader (`TeacherLessonReports.tsx:264`), a few hundred pixels under the new privacy box, which says "The school's lesson monitor runs on a cloud server (an Oracle virtual machine)" (`:86-88`).
- AGENTS.md (owner, 28-30 Nov 2026): the monitor runs on the Oracle VM (`nightly.py --watch --remote`), and `learn_from_answers` adds samples there.
- C4 says it removed every "laptop" from these screens. It reworded Voices' steps, but this sentence sits outside Aurelia's files and was missed.

Why it matters:

- It tells a teacher where children's voiceprints are made and kept. That is biometric data.
- It is now the same class of error as R7 Major 1, and it contradicts the corrected line on the same screen.

Fix (its owner, via the lead): reword it, for example: "Your answers also teach the lesson monitor each child's voice (only children whose parents agreed to voiceprints)." Grep `src/lib/lessonMonitorVoices.ts`'s header comment ("The overnight job", `:4`) and `VoiceGroups.tsx:16` ("known to the laptop") at the same time. Not scored against Aurelia except as the reason the pilot's and the workspace's functional ratings stay at 4.

### [Minor] 1. The privacy line's audio sentence drops a condition AGENTS.md states, and is shown for every recording

Evidence:

- `MONITOR_PRIVACY.audio` (`lessonMonitor.ts:33`): "The lesson's audio is due for deletion 3 hours after its report is saved. The deletion waits while…".
- AGENTS.md: "No report, a failed or refused run: the audio stays." In that case the class recorder's own retention applies: `retention_days`, default 30 and up to 180 (`20261112100000_class_recorder.sql:135, 920`).
- The workspace shows the sentence whenever the audio is `present` or `deleted` (`ProcessingLifecycle.tsx:104-111`). That includes:
  - a lesson whose class is not switched on for the monitor;
  - a run that was refused (no report will ever be saved);
  - audio already deleted ("Audio: deleted." followed by "due for deletion… The deletion waits…").

Why it matters: a privacy sentence that reads as "this audio goes within hours" while the audio is kept for weeks. Every sentence is true on its own; together they mislead in the comforting direction.

Fix:

- Add AGENTS' condition to the shared wording: "If no report is made (the class is not switched on for the monitor, or the run was refused or failed), the audio stays until the class recorder's keep-days end."
- In the workspace, say the case the lesson is in, from what it already reads: `monitorOn`, the run outcome, and `audio`.
- For `deleted`, show only the `where` sentence.
- Have the owner confirm, with decision 5.

Files: `src/lib/lessonMonitor.ts`, `src/components/lessonWorkspace/ProcessingLifecycle.tsx`.

### [Minor] 2. After a refused approval the page says "Ready to approve" twice, in green, beside the failure, with two buttons that do the same

Evidence:

- `c4li-approve-failed-page-390.png`:
  - the failure "The report was not approved" with "Try again" (y=222-493);
  - then a green tick: "Ready to approve. You will see what goes to families…" (y=512-552);
  - then the bar: "Ready to approve" (y=610) and the filled "Approve and share with families" (y=628-672).
- `ErrorState`'s retry is `onApprove` (`:692-696`), and so is the bar's button (`:773`).
- Related: when the lesson read fails, one failure is said four times: the header `ErrorState` (`:829-833`), "Each child" (`:501-504`), the Approve section (`:726-739`) and the bar (`:762`). Two of those blame "the class list" when the lesson read failed.

Why it matters: a success colour next to a refusal is a mixed signal at the moment of sending to families. The repeats push the one thing to do further down.

Fix:

- While `approveFailure` is set, drop the green "Ready" line.
- Make the bar's text "Not approved yet" in ink, with its button "Try again".
- Remove the `ErrorState`'s own retry, or the bar's, so only one route remains.
- When `lesson.isError`, say it once in the header. The section and the bar then read "Waiting for the lesson's details" without a second Retry.

File: `TeacherLessonReportReview.tsx`.

### [Minor] 3. After a refusal, focus is on the dialog, not on its safe action

Evidence:

- `c4li-approve-failed-1280.png` draws a dark 2 px ring around the whole dialog (x=416-864, y=237-662). The busy capture of the same dialog has none (y=304-596). That is the content container's focus ring.
- The cause, in code: the focused action button is `disabled` while busy (`ConfirmDestructiveDialog.tsx:116`). A focused element that becomes disabled loses focus, and Radix's trap puts it on the container. Nothing restores it when the button is enabled again.

Why it matters:

- The brief asks for dialogs that focus the safe action.
- A keyboard or screen-reader user meets "It did not work." with focus on nothing actionable.

Fix:

- While busy, keep the button focusable: `aria-disabled="true"` and ignore the click, not `disabled`.
- Or, on failure, focus the keep button through a ref (`AlertDialogCancel` accepts one).
- Add the focus check to the rendered dialog case.

File: `src/components/ConfirmDestructiveDialog.tsx`.

### [Minor] 4. A failed recording: a raw code in a teacher's sentence, "failed" twice, and absence worded as permission

Evidence (`c4li-recording-abandoned-1280.png`):

- "Recorded in class: failed. The recording failed (switch_off). 21 min of audio were saved." (y=555-575). `switch_off` is `class_recordings.abandon_reason`, printed raw by Aurelia's `lessonWorkspace.ts:225`. It also means the recorder was switched off on purpose, which red "failed" misnames.
- The teacher (the lesson's own) is told "No lesson monitor report you can open for this lesson. A report opens only for the lesson's own teacher…" (y=590-655; `speakerKinds.tsx:141`). Then "What was recorded" adds "The lesson monitor's transcript and talk time are not among these sources for this login" (y=762-806; `LessonWorkspace.tsx:604-609`, chosen by `monitorHidden = !visible`). For this teacher the reason is that no report exists, not who they are.

Fix:

- Map `abandon_reason` to words: `switch_off` → "the recorder was switched off for this class", `session_canceled` → "the lesson was cancelled", `deletion requested` → "a deletion was asked for"; any other reason → "it did not finish".
- Say the state once: "Not recorded: the recorder was switched off. 21 min were saved."
- When the caller is the lesson's teacher and there is no report, say "No lesson monitor report was made for this lesson", and drop "for this login" from the "What was recorded" line.

Files: `src/lib/lessonWorkspace.ts`, `src/components/lessonWorkspace/LessonWorkspace.tsx`, `speakerKinds.tsx`.

### [Minor] 5. Phone bar and dialog craft

Evidence:

- The approval bar's hairline and background stop 16 px short of each edge, because `-mx-4` is set against a 32 px page gutter (`c4li-approve-failed-page-390.png` y=586, x=81-439; `:749`). A bar meant to sit across the screen looks cut.
- The approve dialog's first line leaves "part." alone (`c4li-approve-failed-1280.png` y=336).

Fix:

- Match the bar's negative margin to `Page`'s gutter, or make it full-bleed and pad the inside.
- Shorten the line ("Each family sees the class part and its own child's part.") or set `text-wrap: pretty` on the description.

### [Minor] 6. VoiceGroups is fixed from outside, and only in one of its two homes

Evidence:

- `VOICE_GROUPS_FRAME` adds `[&_select]:min-h-hec-target [&_[data-group-spans]_button]:min-h-hec-target [&_.animate-spin]:animate-none` (`LessonWorkspace.tsx:84-86`). It leaves out the per-line Play buttons (`VoiceGroups.tsx:95-98`, text-height), and it freezes `Loader2` mid-glyph as the only "Saving" sign (`:122`).
- The pilot reader renders the same component unframed (`TeacherLessonReports.tsx:264`): 36 px select and a bare `animate-spin`.
- This is R6 Minor 12 and R5 Minor 17, now with a larger outside override.

Fix: VoiceGroups' owner changes the file itself:

- `min-h-hec-target` on the select and on every Play;
- "Saving…" in words with no spinner;
- `flat` / `headingAs` props.

Then delete `VOICE_GROUPS_FRAME`. Until then, apply the same frame in the pilot reader so both homes agree.

### [Minor] 7. Voices: the tile still wraps, and the age is said four times in two units

Evidence (`c4li-voices-stale-1280.png`):

- "Partly out of / date" wraps in a 147 px tile (x=613-703, y=630-668; `voiceKit.tsx:93`).
- The age is given four times: the header badge "Out of date: 80 hours old" (`VoiceObservatory.tsx:61`), "older than 36 hours" (y=352), the verdict's "published 3 days ago" (`ageWords`, y=811), and the facts line "3 days ago" (y=893).
- Two small-text paragraphs still stand above the tiles (y=352-412, y=465-547).

Fix:

- Make the tile word "Seconds stale" or "Part stale", or let the tile grid's minimum width hold "Partly out of date".
- Use `ageWords` in the header badge too, so the age has one unit.
- Drop "older than 36 hours" from the paragraph, since the badge says it.
- Fold `BASIS_NOTE` under a "What these figures are" disclosure, so one paragraph is left.

### [Minor] 8. Voices' Privacy region describes the database's check as it was before 20261130210000

Evidence:

- `PrivacySection.tsx:33-35`: "The database refuses… an enrolment entry with more than a child's id, seconds and samples."
- `20261130210000_voice_roll_call.sql:89-90` (on main, waiting for the owner's paste) accepts `lessons`, `newest` and `roll_call_s` too.
- "From the lesson monitor's published figures" (`:28-30`) lists seconds and samples only.

Why it matters: this region exists to tell an administrator exactly what the database accepts about children. Once the migration is pasted, it is wrong.

Fix: name all six keys, "the child's id, seconds, samples, lessons, newest sample's date and roll-call seconds", or word it so it does not depend on the migration ("only per-child counts and dates, never a voiceprint or audio"). Add a case in `voice-admin.test.mjs` that reads the key list from the newest migration.

### [Minor] 9. The bare address traps Back, and the reset page's signed-out notice cannot be reached

Evidence:

- `Index.tsx:34`: a signed-out visit to `/` calls `navigate("/auth")` without `replace`. History becomes `/` → `/auth`. Back returns to `/`, which pushes `/auth` again, so the person cannot leave by Back. `/` is a public path, so `StartupGuard` (`:48`) does not redirect first.
- `useAuth.tsx:52-56` pushes `/auth` on every SIGNED_OUT, on public pages too: reset, `/claim`, `/feedback`.
- So C3's "This device is no longer signed in" notice on reset is replaced by sign-in at once (`c4li-reset-signedout-390.png` shows only the plain form; C4 "Needs the lead" 5). On the reception feedback tablet, a staff session expiring would throw a visitor's half-typed message to sign-in.

Fix:

- `return <Navigate to="/auth" replace />` in `Index.tsx`, with no effect and no `null` frame.
- In `useAuth.tsx`, navigate on SIGNED_OUT only when the current path is not public (reuse `StartupGuard`'s `isPublicPath`), and with `replace`.

Files: `src/pages/Index.tsx` (lead, `50dafda4`), `src/hooks/useAuth.tsx`.

### [Minor] 10. The failed-link page's way to the access card does not look like a link

Evidence:

- `c4li-reset-failedlink-390.png` y=538-616: "No email for this account, or it is a school login? Use the code on your access card instead." It is soft-ink body text with no underline.
- In code it is a `Link` to `/claim` (`ResetPassword.tsx:243-249`).

Why it matters: the families most likely to land here, with school logins and no email, are told what to use but not shown where.

Fix: end the line with a visible link phrase in the house link style ("Use my access card", underlined, `text-hec-brass`), and keep the explanatory sentence as plain text.

### [Minor] 11. On a phone, Send's reasons appear below the fold behind the sticky Send

Evidence:

- The one alert is rendered after the name, contact and consent fields, just above the sticky Send (`ReceptionFeedback.tsx:251-270`).
- `send` sets `problems` and returns without moving focus (`:93`).
- A visitor who presses Send near the top of `feedback-390.png` sees only red borders. The words are about 400 px below, under the bar.

Fix: on refusal, focus the first invalid field (the message textarea, or the first relation radio) and `scrollIntoView({ block: "center" })` at the app's motion level. Or render the alert directly under the heading. Keep `role="alert"`.

### Carried, still open (fixes as written in R7, R6 and R5)

- R7 Minor 7: the Lark card (another session's).
- R5 Minor 8 (rest): the playhead position at the top of the workspace.
- R5 Minor 9 (rest): the shell strip clipped with no fade at 390.
- R5 Minor 13: the paper mark.
- R5 Minor 14 (rest): the shell's round mark.
- Press compression keyed to the operating system's setting, not to `useMotionLevel()` (`button.tsx:50`).

## 5. What would raise each score to its bar

### Lesson workspace: 79 → 95

Every category needs 4 or more, and most need 5.

1. **Hierarchy (3 → 5):** fix Major 1, and Minor 2. Then recapture `c4li-report-problems` and `c4li-report` at 1280 and 390. Their first screens must differ, and must name the state.
2. **Functional (4 → 5):** fix Minors 1 and 4, and have Major 2 fixed by its owner.
3. **Accessibility (4 → 5):** fix Minor 3, and the per-line Plays (Minor 6).
4. **Responsive (4 → 5):**
   - the compact Rebuild on a phone (Major 1);
   - Minor 5;
   - the shell strip's right-edge fade, as the inner track has (`LessonWorkspace.tsx:450`).
5. **Craft (4 → 5):**
   - Minor 5;
   - the stacked "Staff only" chips: put the chip beside the heading (`Section` `action`), not on a line of its own;
   - dark captures of the Report region.
6. **Animation (4 → 5):** "Saving…" in words in VoiceGroups. Press compression keyed to `useMotionLevel()`.
7. **Performance (4 → 5):** move the playhead position into a small store.

### Lesson reports list and pilot: 82 → 90

1. Recapture `li-list-390`, `li-list-1280` and `li-monitor-1280`. Without them, craft and responsive stay at 4 from code.
2. Major 2 (by its owner). Frame VoiceGroups in the pilot as in the workspace (Minor 6), so that its spinner and its 36 px select go.
3. Put the privacy box's last two sentences behind "Where the audio goes" (the `ServerDetails`-style disclosure), so the first report is in the first phone screen.

### Voices: 83.4 → 95

1. Minors 7 and 8.
2. At 390: Refresh as a compact outline button in the header line, so the verdict is in the first screen. Recapture `li-voices-390`.
3. "Details for the developer" on the kit's `Disclosure`.

### Sign-in, reset, claim: 88.6 → 92

1. Minors 9 and 10.
2. An inline SVG mark in brass ink, a few KB (R5 Minor 13). This needs the logo as a vector from the owner.
3. The same mark in the shell (R5 Minor 14).
4. Press compression keyed to `useMotionLevel()`.

### System screens and feedback: 88.4 → 92

1. Minor 11.
2. The mark.
3. Capture the loader, offline and error screens at 390 and 1280, light and dark. Animation and responsive cannot rise without them.

## 6. Genuinely good: keep it

- **`ConfirmDestructiveDialog` busy and refusal.** Words, a still hourglass, `aria-busy`, a polite status line, open until the server answers, refusal in house words. It is proven by a test that renders the real dialog and fails on the old one. This is the pattern every other confirmation should use, the Lark card included.
- **`MONITOR_PRIVACY` as one source.** Every sentence traces to AGENTS.md, the report window is said only when it was read, and both pages use the same words. Extend it (Minor 1); do not fork it.
- **The four-valued class list** (`ready` / `loading` / `failed` / `no_lesson`). Approve, the bar and "Each child" all read one decision.
- **`reliabilityVerdict`.** A stale verdict is in the past tense, dated and never green.
- **The reset page's states** now hold on screen. The account change is said first, with the typed passwords cleared. The failed link has one action and both languages.
- **The bare-address diet** (`50dafda4`). It is a measured, real gain for every signed-out phone.
- **The classroom-tools tab** that measures and avoids bottom bars and controls, instead of covering them.

## 7. What I could not judge

- **The problems state of the Report region** (its capture is the ready state's), the class list loading, and the whole draft below the fold: the AI label, "Built from", the name suggestions, the quiz, the photos to share. All are judged from code.
- **The pilot reader's new privacy box, the list's one-line phone description, and the pilot's new Sections:** not recaptured.
- **`c4li-record-failed-1280.png`:** shifted by 467 px (see the capture notes). R6 Minor 4's source line is still unseen.
- **The signed-out notice on reset:** unreachable (Minor 9). The workspace's Processing region with its new "Where the audio goes" line: not captured.
- **Dark mode:** no R8 capture.
- **Motion:** from code only. The dialog's focus after a refusal is inferred from the ring in the capture and the code (Minor 3), not watched with a keyboard.
- **The Vietnamese:** "(không bắt buộc)" and "N sao" are drafts waiting for the owner. The privacy sentences wait for the owner's decision 5.
- **Suites, type-check and lint:** not run (read-only brief). I read the new rendered cases; I did not execute them.
- **Process notes, not scored:**
  - C4 added one read (`useMonitorReportDays`) and edited `scripts/pgtest/*`, both outside contract rules 1 and 9 as written. Both were disclosed and asked for by R7.
  - The privacy wording shipped to main before the owner confirmed it.
