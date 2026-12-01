# R7-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 7 (after corrective round C3)

Reviewer: independent and read-only. I built none of this and wrote none of the earlier reviews. I read the code at HEAD `fefafc49` (main, deployed) in the `aurelia-cont` worktree and diffed it against `800907af`, the code R6 reviewed. The commits in scope:

- `baf48702`: merge of `aurelia/c3-li` (27 files, +1759 / -466; `TeacherLessonReportReview.tsx` alone is +1020 lines changed).
- `5c0a1c36`: the lead's `tone="confirm"` on `ConfirmDestructiveDialog`, so approving is no longer drawn red.
- `ff549c3a`: the lead's fix that counts quiz questions only from an array.
- `e332df72` / `fefafc49`: merges of main. Other sessions' work lands on these screens through them: the voice roll call in Who spoke, and the Lark "Mic files left out" card in Recording.

Not in scope: the lead's working-tree change to `src/pages/Index.tsx` / `src/pages/legacyHubs.tsx`. It is not in HEAD, so I noted it and did not review it.

**Motion was judged from the code, not seen.** The screenshots force reduced motion and are one viewport tall. The 390 px shots use a phone frame. Under the read-only brief I ran no suite, type-check or preview.

### What the captures show and do not show

I checked every capture by MD5:

- `r7/li/li-lesson-recordfail-1280.png` = `r7/li/li-lesson-1280.png` again (`f668ca40…`). This is the third round of the same duplicate. The new `c3-lesson-recordfail-1280.png` is real: the admin's Recording region with the alert.
- `r7/auth/c3-auth-reset-switch-390.png` = `r7/auth/auth-reset-390.png` (`2047a123…`). The account-changed notice is not shown, because the fake auth sends no second account (C3 "Needs the lead" 2).
- `r7/auth/auth-reset-failedlink-390.png` differs from `auth-reset-390.png` only by the text caret. It still shows the form, not the expired state. The URL-encoded recipe in `preview/visual-ux/screens/auth.ts:33-37` was not used.
- **No capture, in any round, shows the Report region** (`view=report`). This is where the workspace opens by default (`workspaceRegionOf`, `lessonWorkspace.ts`). Every `li-lesson-*` and `w-li-lesson-*` capture is `view=recording`. C3 rebuilt this region completely, and it is judged here **from code only**.
- `zoom200-auth-reset-1280.png` has a blank paper band over its top ~200 CSS px, which hides the brand, the heading and the first line. Nothing in `AuthFrame.tsx` (no fixed or sticky element below `lg`) explains it. I treat it as a capture artefact and could not judge reset at 200 %.
- Byte-identical to R6, so R6's judgment stands: `auth-1280`, `auth-390`, `auth-dark-390`, `claim-390`, `notfound-390`, `li-monitor-1280`.

## 1. Verdict

- Lesson workspace (`/teacher/lesson-report/:id`): **81/100 - NEEDS REFINEMENT** (R6 79, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **75/100 - NEEDS REFINEMENT** (R6 82, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **82/100 - NEEDS REFINEMENT** (R6 85, bar 95)
- Sign-in, reset, claim: **89.6/100 - NEEDS REFINEMENT** (R6 85, bar 92)
- System screens and the public feedback form: **86/100 - NEEDS REFINEMENT** (R6 83, bar 92)

C3 did most of what its status file says.

- **The Report region is now on the system in code.** It has Aurelia Sections with hairlines, a label above every field, Absent in red with its word, named dialogs that stay open until the server answers, house wording with the server's message behind "Details", a labelled AI draft, shaped loading, and a phone approval bar.
- **Reset is fixed and seen.** Its submit is back in the first phone screen, and the account it names follows every auth event.
- **The record's alert is fixed and seen.** It no longer names the lesson plan.
- **Voices no longer prints a command line.**
- **The feedback form no longer answers "I am a…" for the visitor.**

Three things keep every score under its bar:

1. **A new Major on truth.** The pilot reader's privacy line still says the reports are written "overnight" on "the school laptop" and deleted after "30 days". AGENTS.md (owner, 30 Nov 2026) says the lesson monitor now runs on a VM and takes a lesson within 3 minutes. The workspace reads the retention days from the settings; this line hard-codes 30.
2. **The flagship's default region is still unseen**, now after a full rebuild. In code, its approval dialog shows a spinner and hides "Approving…". The page says "Ready to approve" while Approve is disabled whenever the class list is loading or could not be read. The region has several filled primary buttons.
3. **Carried items are still open:**
   - the assistant button over content, now also over the new approval bar;
   - the pale 60 KB mark and the shell's green disc;
   - the strip's triple statement;
   - the 36 px controls in VoiceGroups;
   - suites that test source text, not behaviour.

The three drops need saying. The list and pilot reader fall 7 points mostly because of the privacy line, plus a spinning download button that R6 did not count. Voices falls 3 points on evidence that only the new stale capture shows. None of these drops is a regression caused by C3.

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:**<br>- The regions sit on a sunken track, distinct from the shell's open strip (`li-lesson-1280.png`: track y=435-478, shell strip y=95-137).<br>- Rebuild is gone from the Recording header (compare `r6/li/li-lesson-1280.png` x=1047-1167, y=343-387).<br>- In code, the Report region is hairline sections with no card inside a card (`TeacherLessonReportReview.tsx:84-99, 135, 377`).<br>**Against:**<br>- The default region has never been seen.<br>- In code it has up to four filled primaries (Minor 4).<br>- The new Lark card in Recording is a shadcn `Card` (Minor 7). |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:**<br>- On a phone, Play is now the first control under the header (`li-lesson-390.png` y=476-520).<br>- The approve dialog says what goes out, counted from `buildApproval`'s own arguments (`:267-283`, `approvalSummary`).<br>- The phone bar names the first problem and jumps to its field (`:683-701`, `jumpTo` `:286-301`).<br>**Against:**<br>- The strip's triple statement is still there (`SpeakerStrip.tsx:112-140`, R5 Minor 7).<br>- On desktop, problems are listed only at the end of about 14 sections (`:642-679`).<br>- "Ready to approve" shows beside a disabled Approve (Minor 3). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:**<br>- "Details" uses the kit's `Disclosure`, and its chevron turns only while motion is on (`ServerDetails.tsx:33-46`).<br>- The transcript legend's chevron now honours the app's Off (`TranscriptPlayer.tsx:317-319`).<br>- `jumpTo` scrolls smoothly only at "full".<br>- No spinner in the page's own source.<br>**Against:**<br>- The approve and delete dialogs render the shared Button's `Loader2` (Minor 1). It is `motion-safe` only, so it spins at the app's Off.<br>- VoiceGroups still spins while saving (`VoiceGroups.tsx:122`). |
| Functional completeness | 15 | 4 | 12.0 | **Good:**<br>- R6 Major 1's list is done in code: named dialogs that stay open on refusal (`ConfirmDestructiveDialog.tsx:65-80`), the refusal in house words with Details (`:63-72, 321-325, 647-651`), Absent `danger` with its word (`:486-489`), `hanoiDateTime` on the badge (`:725`), `lessonDay` on the due date (`:608`).<br>- R6 Minors 3, 4 and 5 are fixed.<br>**Against:**<br>- A failed class-list read leaves Approve disabled with no reason or retry (Minor 3).<br>- A failed class-book read says "book not set" (Minor 6).<br>- The Lark dialog closes before its server answers (Minor 7). |
| Navigation and discoverability | 10 | 5 | 10.0 | **Good:**<br>- One rule for the region, shared by the tabs and the header (`workspaceRegionOf`).<br>- `?t=` and `?group=` still work.<br>- The problem list's buttons land on a field, never on the quiz's "Set it" switch (`:291-298`). |
| Responsive behaviour | 8 | 4 | 6.4 | **Good:**<br>- Rebuild is no longer above Play.<br>- 200 % zoom holds (`zoom200-li-lesson-1280.png`).<br>**Against:**<br>- The shell strip is still clipped with no cue (`li-lesson-390.png` y=78-120). The inner track fades but cuts "Who spok" (y=365-408), and at 768 it cuts "Proces" (`w-li-lesson-768.png` y=383-426).<br>- The assistant button covers the strip at 390 (y=772-828) and the legend at 768 (x=688-744, y=820-876). In code it also sits on the new approval bar (Minor 2). |
| Accessibility | 7 | 4 | 5.6 | **Good:**<br>- Every field has a visible label (`Labelled`).<br>- Ticks are 44 px (`TickLabel`).<br>- The photo ticks are named by place and caption (`:622-623`).<br>- Decisions are spoken (`:521-523`).<br>**Against:**<br>- About eight fields' accessible names differ from their visible labels, and repeated controls are not told apart (Minor 5).<br>- The busy confirm button has no accessible name (Minor 1).<br>- VoiceGroups controls are 36 px (R6 Minor 12). |
| Performance | 5 | 4 | 4.0 | **Good:**<br>- `play` reads the head from a ref and is stable (`useLessonAudio.ts:152-154, 342-381`).<br>- VoiceGroups is memoised with one stable callback (`LessonWorkspace.tsx:91, 275-279, 533`). That was R6's 20 Hz list re-render.<br>**Against:**<br>- The position still lives at the top of the workspace, so the rest of the region still re-renders with the playhead.<br>- Every keystroke `structuredClone`s the whole draft and re-renders the editor (`:212`; unchanged by rule, but costly on a long draft on a phone). |
| Design consistency | 5 | 3 | 3.0 | **Good:** the default region is now on the system (R6 rated 2).<br>**Against:**<br>- Confirmation is done two ways on one page: `ConfirmDestructiveDialog` against the Lark card's raw `AlertDialog`.<br>- The download is worded two ways: the header's "Building 3 of 12…" against the list's spinning "3/12" (Minor 10).<br>- The confirmation component is named "Destructive" but now also confirms.<br>- VoiceGroups is still restyled from outside (`LessonWorkspace.tsx:80-84`). |
| **Total** | | | **81.0** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** one left edge with the workspace and the monitor (`li-list-1280.png` x=336, as `li-lesson-1280` and `li-monitor-1280`).<br>**Against:** the pilot still ends in legacy bordered cards (`li-monitor-1280.png` y=672-900). |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:** "Ready for you to review (1)" comes first.<br>**Against:** at 390 the first actionable card still starts at y=690, under a five-line description and two filters (`li-list-390.png`, unchanged). |
| Animation and interaction (code) | 15 | 3 | 9.0 | **Good:** a held Play is said in ink, and the part stays loaded so the next press plays inside the tap (`TeacherLessonReports.tsx:347-381`).<br>**Against:** each list row's "Download reports" spins with a bare `animate-spin`, not even `motion-safe`, so it spins under the OS reduced-motion request too (`ClassReportDownload.tsx:363`, used at `TeacherClassReports.tsx:182, 208`). R6 did not count this. |
| Functional completeness | 15 | 3 | 9.0 | **Against:**<br>- The privacy line is now contradicted by the owner's own record (Major 1).<br>- A failed download is toasted with the server's raw message (`ClassReportDownload.tsx:347`). |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged and strong. The strip is lit, and "All monitor reports" goes back over its entry. |
| Responsive behaviour | 8 | 4 | 6.4 | The filters stack. The assistant button still sits on the review card's chevron (`li-list-390.png` x≈383-439, y≈772-828). |
| Accessibility | 7 | 4 | 5.6 | A held Play is `role="status"`; a failure is `role="alert"`. Nothing exceptional. |
| Performance | 5 | 4 | 4.0 | The search example is built from rows already read (`TeacherClassReports.tsx:216-221`); no new query. |
| Design consistency | 5 | 3 | 3.0 | **Against:**<br>- The download is worded two ways (Minor 10).<br>- The retention period comes from a constant here and from the settings in the workspace (Major 1).<br>- The pilot keeps shadcn `Button` / `Input` and `card` sections. |
| **Total** | | | **75.0** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Against:**<br>- The Privacy tile still wraps "From the / code" (`li-voices-1280.png` x=1081-1180, y=555-590).<br>- In the stale state, the Enrolment tile wraps to three lines with its icon floating (`c3-voices-stale-1280.png` x=600-747, y=641-740).<br>- Two unheaded small-text paragraphs float above the tiles (y=393-457 and y=508-584). |
| Information hierarchy and usability | 15 | 4 | 12.0 | Unchanged. On a phone, the verdict "Is it meeting its bar?" is below the first viewport (`li-voices-390.png`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | `DataReveal` is removed from the three charts (owner, 30 Nov). Bars and lines still grow in place through `chartTheme().animationProps`, which honours the motion level (`ReliabilitySection.tsx:65-97`, `ModelsSection.tsx:82-135`, `VerificationSection.tsx:68-92`). |
| Functional completeness | 15 | 4 | 12.0 | **Good:** no command line in the stale or missing path or in Enrolment (`c3-voices-stale-1280.png` y=404-447; `EnrolmentSection.tsx:95, 128`).<br>**Against:** the verdict badge reads green "Meets the bar" on figures 80 hours old (`c3-voices-stale-1280.png` x=1090-1216, y=862-888; `ReliabilitySection.tsx:38-40` ignores freshness) (Minor 8). |
| Navigation and discoverability | 10 | 5 | 10.0 | Tiles, `#voice-*` anchors and "Back to the regions" are unchanged. (The shell's sidebar hides the active entry: Minor 9, scored against no interface.) |
| Responsive behaviour | 8 | 4 | 6.4 | The full-width Refresh is still the first phone control (`li-voices-390.png` y=380-423). The assistant button covers the Privacy tile (y=772-828). |
| Accessibility | 7 | 4 | 5.6 | Unchanged: six identical "Back to the regions" links. |
| Performance | 5 | 4 | 4.0 | One rpc. Removing `DataReveal` removed three IntersectionObservers. |
| Design consistency | 5 | 4 | 4.0 | "Details for the developer" is still a bare `<details>`. |
| **Total** | | | **82.0** | |

### Sign-in, reset, claim (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** reset is one calm column again. One line names the account (`auth-reset-390.png` y=268-305), and it composes at 768-1920 (`w-auth-reset-*.png`).<br>**Against:** the mark is still pale gold on paper and 60,544 bytes (`public/images/hec-mark-gold.png`; `auth-1280.png` x=64-115). |
| Information hierarchy and usability | 15 | 5 | 15.0 | R6's regression is fixed: the order is heading, account, two fields, then submit, with the submit inside the first 390 viewport (`auth-reset-390.png` y=614-685). "Not your account?" is offered only when the session did not come from the link (`ResetPassword.tsx:340-357`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** the toggle uses the kit's `Disclosure`.<br>**Against:** press compression is still the shared Button's `motion-safe:active:scale-[0.98]` (`button.tsx:50`). It honours the OS setting, not the app's Off. |
| Functional completeness | 15 | 5 | 15.0 | **QA-ENGINEERING-3 Minor 4, in code:**<br>- Every auth event's session is passed through a pure rule (`resetAccount.ts:31-47`; `ResetPassword.tsx:91-116`).<br>- The typed passwords are cleared on a change of account.<br>- Signed out blocks the submit (`:164`).<br>- The notice goes when the original person is back.<br>- No new auth call and no sign-out.<br>**Not seen:** the change (`c3-auth-reset-switch-390.png` = the normal form) and the failed link. |
| Navigation and discoverability | 10 | 5 | 10.0 | `?next=` is still checked and carried. |
| Responsive behaviour | 8 | 5 | 8.0 | Sign-in, claim and reset keep their task in the first 390 viewport. Reset composes at 768, 1024, 1440 and 1920. |
| Accessibility | 7 | 4 | 5.6 | The change notice is `role="alert"`; the toggle has `aria-expanded` / `aria-controls`. Nothing exceptional. |
| Performance | 5 | 4 | 4.0 | A 60 KB PNG for a 40-48 px mark. |
| Design consistency | 5 | 4 | 4.0 | After sign-in the shell still shows `/favicon.jpg` in a round frame (`Layout.tsx:213, 292, 299`; top-left of every `li-*` capture). |
| **Total** | | | **89.6** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** four outlined choices with nothing chosen, and Send the one filled control (`feedback-390.png` y=625-683, y=765-832).<br>**Against:** the pale mark. |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged and good. |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged. The loader, offline and error screens are still not captured. |
| Functional completeness | 15 | 5 | 15.0 | **R6 Minor 8 is fixed:**<br>- `relation` starts as "" and resets to "" (`ReceptionFeedback.tsx:62, 139`).<br>- Send asks in EN/VI and sends nothing (`:83-84`).<br>- The insert row is unchanged in code (`:87-90`). |
| Navigation and discoverability | 10 | 4 | 8.0 | Unchanged from R6. |
| Responsive behaviour | 8 | 4 | 6.4 | The sticky Send holds on a phone. The loader, offline and error screens are not captured. |
| Accessibility | 7 | 4 | 5.6 | **Good:** a real radio group with native inputs and a visible focus on the card (`:176-200`); focus moves to the thank-you (`:78-80`).<br>**Against:** the rating is still five `aria-pressed` toggles (`:153-157`), and errors come one per Send (Minor 11). |
| Performance | 5 | 4 | 4.0 | The 60 KB mark. |
| Design consistency | 5 | 4 | 4.0 | Two single-choice controls on one form are built two ways: the rating as toggles, "I am a…" as radios. |
| **Total** | | | **86.0** | |

## 3. R6 findings: status

| R6 finding | State in R7 | Evidence |
|---|---|---|
| Major 1: the Report region is pre-Aurelia and unseen | **Fixed in code; still not seen** (4th round without a capture) | The rebuild is real (`TeacherLessonReportReview.tsx`, whole file):<br>- no `Badge`, no `card`, no `font-mono`, no `window.confirm`, no `text-amber-700`;<br>- `SkeletonText` for loading;<br>- `ErrorState` plus `ServerDetails` for failures;<br>- named dialogs;<br>- the phone approval bar.<br>Residue found in code: Minors 1, 3, 4, 5 and 6 below. The suite's "no spinner" case passes on source text while the rendered dialog spins (Minor 12). |
| Minor 2: the reset account panel pushes the submit out | **Fixed, seen** | `auth-reset-390.png`: one line at y=268-305, submit at y=614-685. `ResetPassword.tsx:321-358`. |
| Minor 3: the record's alert names reads it never shows | **Fixed, seen** | `c3-lesson-recordfail-1280.png` y=849-893: "who's-speaking taps, the class list, attendance, points and saved transcripts", with no plan. `RECORD_UNSHOWN_SOURCES` (`lessonWorkspace.ts:1210`). |
| Minor 4: the office's source line says "lesson monitor no" | **Fixed in code; not seen** | `LessonRecord.tsx:114, 286-292`: "only the lesson's teacher can open it", and "none" rather than "no". The capture is cut above the line. |
| Minor 5: a refused Play is worded as deleted audio | **Fixed in code; not seen** | `playRejection` (`lessonWorkspace.ts`, end of the C3 block); both `play()` paths (`useLessonAudio.ts:259-272, 369-379`); in ink with `role="status"` (`RecordingPanel.tsx:250-253`); the pilot too (`TeacherLessonReports.tsx:369-381`). |
| Minor 6: suites test source text, not behaviour | **Not fixed** | Every new case is a regex on source (`lesson-workspace.test.mjs`, commit `84eab6ef`). See Minor 12. |
| Minor 7: Voices prints a command line | **Fixed, seen** | `c3-voices-stale-1280.png` y=404-447; `VoiceObservatory.tsx:123-124`; `EnrolmentSection.tsx:95, 128`. |
| Minor 8: feedback answers "I am a…" for the visitor | **Fixed, seen** | `feedback-390.png` y=625-683 shows nothing chosen; it is a radio group. The rating's toggles remain (Minor 11). |
| Minor 9: the assistant button sits on content at 390 | **Not fixed** | Still in `li-lesson-390.png`, `li-list-390.png` and `li-voices-390.png` at y=772-828, and in `w-li-lesson-768.png`. In code it now also overlaps the approval bar (Minor 2). |
| Minor 10: the left edge moves between the three pages | **Fixed, seen** | x=336 in `li-list-1280`, `li-lesson-1280` and `li-monitor-1280`. |
| Minor 11: dates and examples | **Fixed** | The search example is seen ("e.g. Kindy or 30 Nov", `li-list-1280.png` y=441). `hanoiDateTime` and `lessonDay` are in code, not seen. |
| Minor 12: "Who spoke" controls under 44 px | **Not fixed** | `VoiceGroups.tsx:86-90, 98-101, 121-130` are unchanged (C3 "Needs the lead" 4). |
| Carried R5 Minor 7 (rest): the strip's triple statement | **Not fixed** | `SpeakerStrip.tsx:112-140`. |
| Carried R5 Minor 8 (rest): the playhead redraws the workspace | **Partly fixed** | `play` is stable and VoiceGroups is memoised; the position is still at the top of `LessonWorkspace`. |
| Carried R5 Minor 9 (rest): lesson chrome on a phone | **Mostly fixed, seen** | Distinct track; Rebuild is only on Report (`li-lesson-390.png`). The shell strip is still clipped with no fade (y=78-120). |
| Carried R5 Minor 13: the paper mark | **Not fixed** | Same 60,544-byte PNG. |
| Carried R5 Minor 14 (rest): the shell's mark | **Not fixed** | `Layout.tsx:213, 292, 299`. |
| Carried R5 Minor 16: the pilot privacy line | **Escalated to Major 1** | See below. |
| Carried R5 Minor 17 (rest): the VoiceGroups frame | **Not fixed** | `LessonWorkspace.tsx:80-84`. |

## 4. New findings, most severe first

No Blocker.

### [Major] 1. The pilot reader's privacy line says what is no longer true

Evidence:

- `li-monitor-1280.png` y=379-417 reads: "While the school laptop writes them overnight, whoever is sitting at that laptop could read what it writes. Reports are deleted 30 days after the lesson."
- The source is `src/lib/lessonMonitor.ts:18` (`WORDING.forYouOnly`) and `:31` (`deleted30`), rendered at `TeacherLessonReports.tsx:77`. "30 days pass" is also hard-coded at `:480`.

What contradicts it:

- AGENTS.md, owner 30 Nov 2026: the lesson monitor runs on an Oracle VM (`nightly.py --watch --remote`) and "takes a lesson within 3 minutes of its recording finishing; nothing waits for the night".
- Other sessions already reworded the lifecycle ("not at night, not on a laptop", `recordedLessonState.ts:12`).
- The workspace's own notice reads the retention days from the settings (`useLessonWorkspace.ts:147`, `reportDaysOf(settings)`, passed as `reportDays`). Only this page states a fixed 30.

Why it matters:

- This is the one sentence that tells a teacher who else can read a transcript of their class's children. It now names the wrong machine and the wrong timing.
- It can contradict the retention the workspace shows for the same report.
- The brief's Truth rule: no label the data does not support.

Fix:

- Replace `forYouOnly` with the owner's wording for the VM path, for example: "In this app only you can open these reports: not the office, not parents, not children. They are written by the school's lesson monitor server a few minutes after the recording ends." Have the owner approve it, since it is a privacy statement.
- Build the retention sentence from `reportDaysOf(settings)` as the workspace does, and say nothing when the setting is unknown.
- Use the same source at `:480`.
- Update the comment at `TeacherLessonReports.tsx:24-25` and the suite's wording case.

Files: `src/lib/lessonMonitor.ts`, `src/pages/TeacherLessonReports.tsx`. The words need the owner, through the lead.

### [Minor] 1. The approve dialog spins and hides "Approving…", and its busy button has no name

Evidence:

- `ConfirmDestructiveDialog.tsx:106-113` passes `onClick={confirm}`, an async function.
- The shared Button treats any returned promise as busy (`button.tsx:105-113`, `pendingClick.ts:13-19`). It then renders the label inside `<span className="invisible">` and shows `<Loader2 className="motion-safe:animate-spin">` (`button.tsx:139-143`).
- So "Approving…", "Starting the draft…" and "Deleting…" are never visible. The button's only visible content is a spinner. A `visibility:hidden` label is not read either, so a screen reader meets an unnamed busy button.
- This applies to every `ConfirmDestructiveDialog`, including approve, build again and delete photo.
- C3's preview step 7 ("Confirm shows 'Approving…'") is not what the code renders. C3 "Needs the lead" 1 flagged the spinner; `5c0a1c36` changed only the colour.

Why it matters:

- This is the moment a report goes to families.
- MOTION_SYSTEM s.7 lists spin as an anti-pattern.
- `motion-safe` does not honour the app's Calm / Off.

Fix (in `ConfirmDestructiveDialog.tsx`):

- Call `confirm` without returning its promise to Button: `onClick={() => { void confirm(); }}`. The dialog already holds `busy` and swaps the label.
- Alternatively, give Button a `spinner={false}` option.
- Add `aria-busy` on the action while `busy`.
- Add a render-level test that the busy button's text is the busy label and contains no `svg.animate-spin`.

Consider naming the component for what it now does (`ConfirmDialog`, keeping the old export as an alias).

### [Minor] 2. On a phone, the assistant button sits on the new approval bar

Evidence (code; not captured):

- The phone approval bar is `sticky bottom-0 z-10`, with "Show me" at the right end, or Approve full width on its own row (`TeacherLessonReportReview.tsx:683-701, 791`).
- The classroom-tools button is `fixed bottom-4 right-4 z-40 h-14 w-14` (`ClassroomToolsLauncher.tsx:240`).
- It steps aside only on money pages, or while the page scrolls down (`:211-219`). Any upward scroll brings it back over the bar's right 56 px: about 40 % of "Show me" and the right end of Approve.
- R6 Minor 9 is the same problem; this makes it land on the region's main action.

Why it matters: the bar exists to keep approval in thumb reach, and a fixed button over it defeats that.

Fix (lead, shell):

- Add the lesson report page to the button's step-aside rule below `md`.
- Or let the bar mark itself (`data-hec-action-bar`), and have the launcher lift itself above it while the bar is visible: `bottom: calc(barHeight + 1rem)`.
- Capture `view=report&report=problems` at 390 to check.

Files: `src/components/classroom-tools/ClassroomToolsLauncher.tsx`, `src/pages/TeacherLessonReportReview.tsx`.

### [Minor] 3. "Ready to approve" is shown beside a disabled Approve while the class list loads or fails

Evidence:

- `useLessonRecords` throws on error (`useLessonReport.ts:149-152`). The page never reads `records.error` or `records.isLoading`; it uses only `records.data` (`TeacherLessonReportReview.tsx:209, 243, 268`).
- With no data:
  - every child is named "Child" (`:476, 565, 580`);
  - Approve is disabled (`:676`, `:698`);
  - the text beside it says "Ready to approve. You will see what goes to families…" (`:669-674`) and, on the phone bar, "Ready to approve" (`:692`).
- There is no retry.
- A failed `useLessonInfo` reads "Lesson not found" (`:720`).

Why it matters:

- The teacher is told the report is ready and cannot approve it, with no reason given.
- A failed read reads as absence. That breaks contract rule 3.

Fix:

- While `records.isLoading`: "Loading the class list…" with `aria-busy`, in place of "Ready".
- On `records.error`: an `ErrorState` ("The class list could not be loaded. Nothing was sent.") with Retry `records.refetch()`, above "Each child" and in the bar.
- Say "Ready to approve" only when `records.data` is present.
- `lesson.error` gets an `ErrorState`, not "Lesson not found".

File: `src/pages/TeacherLessonReportReview.tsx`.

### [Minor] 4. The Report region has several filled primary buttons

Evidence (code):

- "Take photo" is `default`, a filled ink button (`LessonPhotoCapture.tsx:84`).
- The plan picker's "Add" is `default` (`LessonPlanPicker.tsx:182`).
- "Build report" is filled when there is no draft (`TeacherLessonReportReview.tsx:735`).
- "Approve and share" is filled (`:791`).
- Every accepted name suggestion becomes a filled `default` button (`:525`).
- `docs/DESIGN_SYSTEM.md` (line 369): "One primary action per screen."

Why it matters: with a draft, the teacher meets three or more filled buttons before the one that sends the report.

Fix:

- Make "Take photo" and "Add" `outline`.
- Draw an accepted suggestion as a pressed outline with a check and a leaf tint, not an ink fill. `aria-pressed` already carries the state.
- Keep one primary: "Build report" with no draft, otherwise Approve.

Files: the three named.

### [Minor] 5. Visible labels and accessible names disagree, and repeated controls are not told apart

Evidence:

- `Labelled` wraps the field in a `<label>` with visible text, but each control also carries an `aria-label`, which overrides it. Five pairs disagree (visible → spoken):

  | Visible label | Accessible name | Where |
  |---|---|---|
  | "Your comment for this family" | "Teacher comment" | `:502-503` |
  | "Suggestion for next time" | "Suggestion" | `:458-459` |
  | "Hint in Vietnamese" | "Question in Vietnamese" | `:879-880` |
  | "English" | "Next lesson" | `:600` |
  | "Tiếng Việt" | "Next lesson in Vietnamese" | `:601` |

- With N children, "Highlight", "Focus next", "Accept" and "Delete" repeat N times with no child or moment in the name (`:497-531`).

Why it matters:

- WCAG 2.5.3 (Label in Name): saying "click Hint in Vietnamese" does nothing for a voice-control user.
- A screen reader user cannot tell which child's "Accept" they are on.

Fix:

- Remove `aria-label` wherever `Labelled` supplies the name, or make it begin with the visible text.
- Name the repeats: `Highlight for ${name}`, `Accept the name suggestion at ${mmss(m.t)} for ${name}`.
- Keep `aria-label="Title"` / `"Points"`: they already match, and the navigation suite types into them.

File: `src/pages/TeacherLessonReportReview.tsx`.

### [Minor] 6. A failed read of the class's book says the book is "not set"

Evidence:

- The `book` query ignores `error` (`LessonPlanPicker.tsx:31-37`), so a refused or dropped read resolves to `text: null`.
- That prints "This class's book is not set. Set it in Admin > class > Settings…" (`:110-112`).
- C3's header comment promises "a failed read said as failed with Try again", which holds only for the lessons and plan reads (`:113-121`).

Fix:

- `const { data, error } = …; if (error) throw error;`
- Render `ErrorState` ("The class's course book could not be read") with Retry.

File: `src/components/lessonReports/LessonPlanPicker.tsx`.

### [Minor] 7. "Mic files left out", new in the Recording region, is off the system (another session's file)

Evidence (`LarkLeftOutFiles.tsx`, from `ddfb5b79` / `cec906b8`):

- It is a shadcn `Card` with `text-sm` / `text-xs` / `text-muted-foreground` (`:44-52, 84-85`). It sits between Aurelia Sections, so it is a card on a page of hairlines.
- The buttons are `min-h-9` (36 px) (`:71-80`).
- Both dialogs use a raw `AlertDialogAction` that closes before the server answers (`:99, 114`).
- "Make the report again" deletes the current report and the teacher's voice answers, yet it is drawn as a plain primary with "Cancel" (`:105-115`).
- Not captured.

Why it matters:

- The house rule puts a destructive step behind a named confirmation that does not look done before it is.
- Contract rule 5: every pressable thing is 44 px.

Fix (its owner, via the lead):

- Use `Section` plus hairline rows and hec type.
- Make the buttons `min-h-hec-target`.
- Use `ConfirmDestructiveDialog` for both, with danger tone and named keep labels ("Keep the file", "Keep this report"), so a refusal is said in the dialog.

### [Minor] 8. Voices says "Meets the bar" in green on figures it calls out of date

Evidence:

- `c3-voices-stale-1280.png`: "Out of date: 80 hours old" (y=316-344), and the Reliability tile says "Out of date". Yet the verdict badge reads green "Meets the bar" (x=1090-1216, y=862-888).
- `Verdict` reads only `r.state` (`ReliabilitySection.tsx:38-45`).
- Same capture, layout: the Enrolment tile's state wraps to three lines, and two unheaded paragraphs stack above the tiles (y=393-457, 508-584).

Fix:

- When the snapshot is stale, the badge reads "Met the bar on 27 Nov", neutral tone, with the age in words.
- Shorten the tile state to "Live; seconds old".
- Fold the stale sentence into the published line under the header, beside its badge, so there is one paragraph, not two.

Files: `src/components/admin/voice/ReliabilitySection.tsx`, `voiceKit.tsx`, `VoiceObservatory.tsx`.

### [Minor] 9. The admin sidebar hides the active entry under its footer (shell)

Evidence:

- `li-voices-1280.png` and `c3-voices-stale-1280.png`: the active "Voices" entry at y≈705-740 is cut by the profile footer (top border y=740).
- No `scrollIntoView` exists for the staff sidebar. Only `StudentNavBar.tsx:139` has one.

Fix (lead): on route change, scroll the active link into view (`block: "nearest"`) with a `scroll-margin-bottom` equal to the footer's height.

File: `src/components/Layout.tsx` (sidebar).

### [Minor] 10. The list's download spins, shows "3/12", and toasts the server's message

Evidence:

- `ClassReportDownload.tsx:363`: `animate-spin`, not `motion-safe`.
- `:364`: `${done}/${total}` with no words.
- `:347`: `toast.error(e?.message …)`.
- Used on every approved row of the list (`TeacherClassReports.tsx:182, 208`). The same `run` follows an approval in the editor (`TeacherLessonReportReview.tsx:263`).
- The editor's header button says "Building 3 of 12…" (`:744-746`).

Fix:

- Reuse the header's wording.
- No spinner (an hourglass at most, as the editor uses).
- A failure in house words with `ServerDetails`.

File: `src/components/lessonReports/ClassReportDownload.tsx`.

### [Minor] 11. The feedback form's rating is still toggles, and errors come one per Send

Evidence:

- `ReceptionFeedback.tsx:153-157`: five `aria-pressed` buttons for one choice, beside a correct radio group.
- `:83-84`: a short message is reported first. Only on the next Send is the missing relation reported.

Fix:

- A `radiogroup` for the stars, or native radios as for "I am a…".
- Check both and list both in the one alert.

### [Minor] 12. A green suite case asserts what the screen does not do

Evidence:

- `lesson-workspace.test.mjs` (commit `84eab6ef`) asserts "no spinner" by `!/animate-spin|Loader2/.test(page)`, which passes.
- The page's approve dialog renders the shared Button's `Loader2` (Minor 1).

This is R6 Minor 6 with a concrete escape.

Fix (lead's scripts):

- Render `ConfirmDestructiveDialog` with a pending promise, and assert the visible label and no spinner.
- Render the editor with `records` rejected, and assert the error and no "Ready to approve".

### Carried, still open (fixes as written in R6 and R5)

- R6 Minor 9: the assistant button over content (see Minor 2).
- R6 Minor 12: VoiceGroups at 36 px, its spinner and "Saving".
- R5 Minor 7 (rest): the strip's triple statement.
- R5 Minor 8 (rest): the position at the top of the workspace.
- R5 Minor 13: the paper mark.
- R5 Minor 14 (rest): the shell's mark.
- R5 Minor 17 (rest): the VoiceGroups frame.

## 5. What would raise each score to its bar

### Lesson workspace: 81 → 95

All categories need 4 or more, and most need 5.

1. **Capture the Report region:**
   - at 390 and 1280, light and dark;
   - in the states `report=none|loading|loadfail|building|failed|problems|ready|approved` and `approve=refuse`;
   - with the dialog open and busy.
   
   Without it, visual craftsmanship cannot go above 4.
2. **Interaction and states:** fix Minors 1, 3 and 6. That lifts interaction and functional to 5 if the captures agree.
3. **Craft:** fix Minors 4 and 5. Craft and accessibility can then reach 5.
4. **Phone:** fix Minor 2 and R6 Minor 9 (the assistant button). Give the shell strip the same right-edge fade as the inner track. Responsive can then reach 5.
5. **Consistency:** bring VoiceGroups to 44 px with `flat` / `headingAs`, and drop `VOICE_GROUPS_FRAME`. Put the Lark card on the system (Minor 7). Settle the confirmation component's name. Consistency can then reach 4-5.
6. **Hierarchy:** collapse the strip's triple statement to one legend with seconds. Show the problem count near the top on desktop (for example in the region's header line). Hierarchy can then reach 5.
7. **Performance:** move the position into a small store, so only the strip, the transcript and the player subscribe. Performance can then reach 5.

### Lesson reports list and pilot: 75 → 90

1. Fix Major 1 (owner's wording; the days from the settings).
2. Fix Minor 10 (no spinner, words, house wording).
3. On a phone, shorten the list's description to one line, or move it under a "What this list is" disclosure, so the first card starts in the first viewport.
4. Move the pilot's last two legacy cards ("Target words", "Stop the pilot") onto `Section`.

### Voices: 82 → 95

1. Minor 8 (verdict on stale figures; tile wrap; one paragraph).
2. The Privacy tile's state on one line.
3. On a phone, move Refresh into the header line as an outline icon-and-word button, so the verdict reaches the first viewport.
4. "Back to the regions" named per region (for example "Back to the regions, from Reliability").
5. The shell's sidebar (Minor 9) for the page to feel finished.

### Sign-in, reset, claim: 89.6 → 92

1. An inline SVG mark in brass ink, a few KB (R5 Minor 13).
2. The same mark in the shell (R5 Minor 14).
3. Press compression keyed to `useMotionLevel()`.
4. Capture the failed link (URL-encoded recipe) and the account change (fake auth "Needs the lead" 2) at 390.

### System screens and feedback: 86 → 92

1. Minor 11.
2. The mark.
3. Capture the loader, offline and error screens at 390 and 1280, light and dark.

## 6. Genuinely good: keep it

- **The Report region's flow, in code.**
  - With no draft, Build runs at once; with one, it is asked first ("Keep this draft").
  - Approve opens a dialog that counts what goes out from `buildApproval`'s own arguments. It focuses "Not yet", stays open on refusal with house words, and leaves the server's message for "Details" on the page.
  - The problem list's buttons land on a field, never on the quiz's own switch.
  - Absent is red with its word.
  - The AI draft is labelled until approved.
  - The build and approve calls and their arguments are byte-identical.
- **`ServerDetails`.** One small, motion-correct way to keep a server's words one press away. Use it elsewhere instead of toasting `e.message`.
- **The reset page's account rule.** `resetAccount.ts` is pure, said against the person the form opened for, clears typed passwords on any change, and blocks the submit when signed out, all without a new auth call.
- **`playRejection`.** "Held", "aborted" and "failed" are three different outcomes, and only a real failure clears the loaded part. The pilot player now plays a loaded part inside the tap.
- **Nothing in Voices is hidden until scrolled**, while the charts still move in place at "full".
- **`workspaceRegionOf`.** One rule for the tabs and the header's actions.

## 7. What I could not judge

- **The Report region** in any state, light or dark, at any width (never captured). Every judgment of it above is from code.
- **The account-changed notice on reset** (`c3-auth-reset-switch-390.png` is the normal form) and **the failed link** (the capture still shows the form).
- **Reset at 200 % zoom:** `zoom200-auth-reset-1280.png` has a paper band over its top that no code here explains. It is likely a capture artefact.
- **Below the fold:** the admin source line (R6 Minor 4), the held-Play line (Minor 5), "Who spoke" (VoiceGroups and the roll call), Processing, and the compact phone player.
- **Dark mode:** only `auth-dark-390`, unchanged.
- **Motion,** from code only. Real audio across parts, a mobile browser's play policy, and the dialog's busy state were not seen running.
- **The Vietnamese:** the new reset and feedback lines are `draft: true` and wait for the owner.
- **Suites, type-check and lint:** not run (read-only brief). I relied on C3's reported counts only for what the suites claim, and found one case that passes on source text while the behaviour differs (Minor 12).
