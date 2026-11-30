# R5-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 5 (C1 LI and C1 AUTH-HOME)

Reviewer: independent and read-only. I built none of this. I read the code in the `aurelia/cont` worktree at HEAD `b638596b`. None of the files I reviewed changed after `15202f8b`. The round's merges are `d979aca6` (C1 LI) and `c5d3e6ea` (C1 AUTH-HOME), plus the lead's `574160b4` (mark moved to `/images`). I diffed against `0cce513d`.

Screenshots are in `scratchpad\aurelia-cont-shots\r5\li\` and `...\r5\auth\`. They use made-up data with reduced motion forced, and the 390 px shots are a phone frame. Every capture shows one viewport only (900 px tall at 1280). So the transcript, the legends and filter, Who spoke, Processing and "What was recorded" are judged from code, not seen.

I ran the three permitted suites, all green:

| Suite | Passed | Failed |
|---|---|---|
| `lesson-workspace.test.mjs` | 456 | 0 |
| `voice-admin.test.mjs` | 135 | 0 |
| `signup-form.test.mjs` | 4 | 0 |

Nothing else was run. **I judged motion from the code; I did not see it.**

## 1. Verdicts

- Lesson workspace (`/teacher/lesson-report/:id`): **77/100 - NEEDS REFINEMENT** (R2 75, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **77/100 - NEEDS REFINEMENT** (R2 70 list, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **82/100 - NEEDS REFINEMENT** (R2 78, bar 95)
- Sign-in, reset, claim: **87/100 (86.6) - NEEDS REFINEMENT** (R2 82 / 80, bar 92)
- System screens and the public feedback form: **79/100 - NEEDS REFINEMENT** (R2 80 system, bar 92)

The round did what its notes say, and most of it well:

- The playhead is the audio element's own `currentTime`.
- `?t=` cues the player without downloading anything.
- Lines with no start time are listed apart and never sought.
- The workspace's Back returns only to the two lists.
- The report body is read once.
- Voices has a route to its six regions, each with its state in a word.
- The claim page carries a checked `?next=`.
- The signed-out screens share one gold mark.

Four new Majors keep the workspace and the list from their bars. A fifth, carried from R2, keeps sign-in from its bar:

1. On a first load the player stops at the end of the first part of the recording, while still saying it is playing.
2. A voiceprint guess is printed as the child's name with a "?".
3. "What was recorded" says "no taps, no attendance" when those reads failed.
4. Searching the list makes its tab strip and menu highlight vanish.
5. (Carried from R2) The reset page changes whichever account is signed in.

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** calm player, strip and header with serif region headings (`li-lesson-1280.png` y=500-900).<br>**Against:** two identical underline tab rows stack on the page (y=95-137 and y=440-480). Who spoke keeps two headings over one list. "What was recorded" mixes shadcn `Badge` / `Button` / `text-sm` into an Aurelia region. |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:** regions in task order; Who spoke opens on the voices to name.<br>**Against:** the Recording region says the four classes three times before the first transcript line (strip class list, legend with counts, filter with the same counts). "Rebuild" is a full-width filled primary above the player on a phone (`li-lesson-390.png` y=357-401). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** an opacity cross-fade at `duration-hec-tab`, off at level off. Smooth scroll only at "full". A seek moves the head at once and pauses the old part. Scrubber keys move 5 s / 30 s / Home / End.<br>**Against:** the head moves by `left`, not a transform (`SpeakerStrip.tsx:86`). |
| Functional completeness | 15 | 3 | 9.0 | Majors 1-3: playback stops at the first part boundary on a cold load; a guess is printed as a name; failed reads are said as "none" in "What was recorded". |
| Navigation and discoverability | 10 | 5 | 10.0 | Strong deep links and return paths:<br>- `?t=` (seconds or m:ss) cues the moment; a link with no `view` opens on Recording.<br>- `?group=` opens Who spoke at the group with focus on its first answer.<br>- Back is labelled for its origin and refuses other sites (`lessonWorkspace.ts:1005-1013`).<br>- "Copy a link to 4:32". |
| Responsive behaviour | 8 | 4 | 6.4 | **Good:** the workspace tabs keep one row with a fade (`li-lesson-390.png` y=440-478); the compact bar is kept clear of the assistant button.<br>**Against:** the shell's section strip above it is also cut, at x=440, so the phone shows two clipped rows. |
| Accessibility | 7 | 4 | 5.6 | **Good:** `aria-current` on the playing line; timestamps are labelled buttons ("Play from 1:58"); the class is in sr-only words; filters use `aria-pressed`; the scrubber has `aria-valuetext`.<br>**Against:** the keyboard path through a long transcript is one 44 px button (or two) per line, with no skip. |
| Performance | 5 | 3 | 3.0 | **Good:** the report body is now read once (the opened mark only while `first_opened_at` is null).<br>**Against:** the whole workspace, including SpeakerStrip's hundreds of spans, re-renders about 20 times a second while playing (`useLessonAudio` at the top of `LessonWorkspace.tsx:245`). `useSessionClassReport` still reads the body a third time. |
| Design consistency | 5 | 3 | 3.0 | ISO dates ("2026-11-29") here and on the list, against "30 Nov 2026" on Voices. LessonRecord's legacy components. VoiceGroups restyled from outside with arbitrary selectors (`LessonWorkspace.tsx:79-83`). |
| **Total** | | | **77.0** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** cards only for "Ready for you to review"; the rest are hairline rows (`li-list-1280.png` y=565-900).<br>**Against:** the search placeholder is cut. The pilot page keeps legacy bordered cards for target words and stopping the pilot (`li-monitor-1280.png` y=600-900). |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:** "Ready for you to review (1)" then "Held, no report yet (6)".<br>**Against:** monitor rows say "Monitor report · date" with no class name. |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** live result count (`FilterBar`); Vietnamese marks folded in search; search and class kept in the URL and restored by Back.<br>**Against:** the strip-and-highlight jump (Major 4) happens as the teacher types. |
| Functional completeness | 15 | 4 | 12.0 | **Good:** every list read throws to ErrorState with Retry; a failed recorder read is said with Try again; filtered empty state; an unlinked recording keeps its actions and says so.<br>**Against:** the pilot still shows a spinner "Opening…" and a legacy card for a gone report (`TeacherLessonReports.tsx:139,146`). |
| Navigation and discoverability | 10 | 3 | 6.0 | Major 4: `?q=`, `?class=` and `?report=` drop the section strip and the menu highlight (`li-list-1280.png` and `li-monitor-1280.png`: no active menu entry, no strip; `li-lesson-1280.png` has both). The in-page "All monitor reports" pushes a history entry. |
| Responsive behaviour | 8 | 4 | 6.4 | Badges and names wrap; filters stack (`li-list-390.png`); the placeholder is cut at both widths. |
| Accessibility | 7 | 4 | 5.6 | Named lists, sr-only "Recording:", h2 groups, live count. "Not linked to a lesson: read here" reads like a control and is not one. |
| Performance | 5 | 4 | 4.0 | Same reads as before; filtering is client-side over at most 200 rows. |
| Design consistency | 5 | 3 | 3.0 | ISO dates. The pilot mixes a shadcn outline Button, a custom "New" chip and `card` beside Aurelia rows. |
| **Total** | | | **77.0** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | An instrument-panel page with a quiet link row and a facts line per region (`li-voices-1280.png`). The same sentence and timestamp repeat under every region (Minor 10). |
| Information hierarchy and usability | 15 | 4 | 12.0 | The verdict comes first and the sample sits beside it. The publish time is said in the header (y=326) and again in each region (y=662). |
| Animation and interaction (code) | 15 | 4 | 12.0 | `DataReveal` runs once. Period changes run through `chartTheme().animationProps` (560 ms, none at off). Jumps scroll smoothly only at "full", and focus follows the jump. |
| Functional completeness | 15 | 4 | 12.0 | Each region states one of: missing, stale, populated, live, static. Each gives its sample and basis, and says that no synthetic benchmark is published. Two freshness words have no basis in the data (Minor 11). |
| Navigation and discoverability | 10 | 5 | 10.0 | Six links name each region and its state. `#voice-<region>` deep links land there with focus, and a reload keeps the place (`VoiceSectionLinks.tsx`, `VoiceObservatory.tsx:58-68`). |
| Responsive behaviour | 8 | 4 | 6.4 | **Good:** two-column links at 390 and the verdict under the title (`li-voices-390.png`).<br>**Against:** a full-width outlined Refresh is the first control on the phone. |
| Accessibility | 7 | 4 | 5.6 | `nav` with a label, sr-only "Region n", focusable regions, `aria-pressed` periods, tables beside charts. |
| Performance | 5 | 4 | 4.0 | One rpc. The period view is recomputed per render; cheap. |
| Design consistency | 5 | 4 | 4.0 | Aurelia throughout. |
| **Total** | | | **82.0** | |

### Sign-in, reset, claim (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** a composed frame with bilingual fields and one primary (`auth-1280.png`, `auth-390.png`).<br>**Against:** the gold mark is pale on paper and its arc tagline is noise at 40-48 px (`auth-1280.png` x=64-115, y=65-110). |
| Information hierarchy and usability | 15 | 5 | 15.0 | **Sign-in:** the task fits in the first phone viewport and the in-app-browser line comes before the form.<br>**Claim:** three numbered steps, with the submit in view at 390 (`claim-390.png` y=758-828).<br>**Reset:** one clear task. |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** the claim says "Setting up…", then "Password saved. Signing you in…", only after the server says yes, in an always-mounted status region with `aria-busy`.<br>**Against:** no press response on the primaries. |
| Functional completeness | 15 | 4 | 12.0 | **Good:** `?next=` is checked by `oauthReturnPath` and carried through claim and back; refused values are not carried; success is separate from code, network and rate-limit failures.<br>**Against:** Major 5 (carried) is still open. |
| Navigation and discoverability | 10 | 5 | 10.0 | Every way in is routed by intent. Every link back from claim keeps the destination (`ClaimAccess.tsx:204-208,273,350,426,471`). |
| Responsive behaviour | 8 | 5 | 8.0 | Nothing important is below the fold at 390. Dark at 390 holds (`auth-dark-390.png`). |
| Accessibility | 7 | 4 | 5.6 | Status regions, errors tied to fields, one stable submit name. |
| Performance | 5 | 4 | 4.0 | Calls unchanged. A 60 KB, 480 px PNG for a 48 px mark (Minor 13). |
| Design consistency | 5 | 4 | 4.0 | One mark across signed-out screens. After sign-in the shell still shows the green disc (Minor 14). |
| **Total** | | | **86.6** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** the 404 is quiet and well set (`notfound-390.png`).<br>**Against:** the feedback form has a large mark with no name and two filled dark controls on one screen (`feedback-390.png` y=672-735, y=784-832). |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:** the 404 and the error screen say the next step in words before the buttons.<br>**Against:** on the feedback form the English question is only a placeholder. |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** the loader fades at 140 ms with a still brass rule and no fake progress.<br>**Against:** Send uses an `animate-spin` spinner. |
| Functional completeness | 15 | 4 | 12.0 | **Good:** feedback success only after the insert answered; "Your words are kept" with Try again; EN/VI on loader, offline, error and not found; the 404 waits for the session before choosing its sentence.<br>**Not seen:** loader, offline and error screens. |
| Navigation and discoverability | 10 | 4 | 8.0 | 404 and boundary Back only with in-app history; "Go to sign in" for a visitor. |
| Responsive behaviour | 8 | 4 | 6.4 | Feedback keeps a sticky Send on the phone. The 404 fits. Loader, offline and error were not captured. |
| Accessibility | 7 | 4 | 5.6 | Star buttons are labelled with `aria-pressed`; the error is `role="alert"`. The feedback page has no `<main>` and no `aria-invalid`. |
| Performance | 5 | 4 | 4.0 | Light pages. The feedback page loads its own copy of the mark from a second URL. |
| Design consistency | 5 | 3 | 3.0 | The feedback form has a different lockup and file for the mark, inline "Send Gửi" against stacked bilingual buttons elsewhere, "·"-joined bilingual errors, and pill choices against the sign-up's boxed radios. |
| **Total** | | | **79.0** | |

## 3. Findings, most severe first

No Blocker.

**[Major] 1. On a first load, the player stops at the end of the first part of the recording.**

Evidence:
- `useLessonAudio.ts:337-348` attaches the `ended` listener in an effect that depends only on `loadChunk`, which never changes, so the effect runs once, on mount.
- At mount, `LessonWorkspace.tsx:431-435` renders `RecordingPanel` (which holds the `<audio>`) only when `visible`. That is false while `useLessonWorkspace` is still loading, which is every cold load and every reload.
- So `ref.current` is null, the effect returns, and no listener is ever attached.
- `RecordingPanel.tsx:16` says the element is "always rendered here, so the hook's end-of-chunk handler can find it". It is rendered only after the data arrives.

What happens:
- At the end of a part, playback stops.
- `status` stays "playing", so the button still reads "Pause" and the transcript line still says "Playing now".
- The animation-frame loop keeps running on a dead position.
- Pause then Play calls `el.play()` on an ended element, which restarts the same part.
- The hook also listens to no `pause`, `waiting` or `error` events, so a headset or OS pause leaves the same false "playing" state.

Why it matters: a teacher can hear only the first part of any lesson, and the player says otherwise. This is the flagship's core action. The preview's 10-second parts would show it the first time someone listens past 0:10.

Fix:
- Bind the element's events where the element is. In `RecordingPanel`, render `<audio onEnded={audio.onEnded} onPause={audio.onElementPause} onWaiting={...} onPlaying={...} onError={...}>`.
- Have the hook export those handlers. They read `live` / `loaded` / `token`, as `onEnded` does now. Delete the effect.
- Or use a callback ref that stores the element in state, and make the effect depend on that element.
- Add a suite case: the element appears after the first render; firing `ended` loads the next part. Firing `pause` on the element sets status to "paused".

Files: `src/hooks/useLessonAudio.ts`, `src/components/lessonWorkspace/RecordingPanel.tsx`, `scripts/pgtest/lesson-workspace.test.mjs`.

**[Major] 2. On the speaker chips, two of the four kinds of speech are not told apart in visible words. A voiceprint guess is printed as the child's name.**

Evidence:
- `speakerKinds.tsx:84-98` shows `speaker.label` for the "suggested" kind, and `lessonWorkspace.ts:751` makes that label `"<name>?"`. So the chip reads "Zoe?".
- The words "computer's guess" and "(the computer's, not confirmed)" are sr-only and in a `title` tooltip only.
- A line carried by the teacher's lapel alone is classed "the computer's" (`lessonWorkspace.ts:586`), but its chip reads "Teacher", exactly like a teacher-confirmed "Teacher".
- The only visible difference is a 1 px dashed `border-hec-line-strong` against a solid `border-hec-ink-soft` edge on a caption-size chip, plus a softer ink.
- The suite checks the class (`lesson-workspace.test.mjs:552-563`), not what the chip shows. The status line "a suggestion is never shown as a name" holds only for the class.

Why it matters: the brief (s.4 Lesson Intelligence; s.7 "never portray ... an unconfirmed biometric suggestion as a child's identity") and the lead's check ask for the four kinds kept apart in words. A teacher scanning the transcript reads "Zoe?" as Zoe.

Fix: every chip that is not confirmed carries its class in visible words.
- Suggested: "Guess: Zoe" (or "Zoe? · guess"), never the bare name.
- Teacher by computer: "Teacher (lapel mic)".
- Mic: already "A child at mic 2". Unknown and overlap already say "Not known" and "Several voices".
- Add a suite case asserting the visible (non-sr-only) text of a suggested chip contains "guess" and never equals the name alone, and that a lapel-only teacher chip differs from a confirmed one.
- Optionally make the dashed edge `border-hec-ink-faint` at 1.5 px so the shape difference is visible too.

Files: `src/components/lessonWorkspace/speakerKinds.tsx`, `src/lib/lessonWorkspace.ts`, `scripts/pgtest/lesson-workspace.test.mjs`.

**[Major] 3. "What was recorded" says nothing was recorded when the reads failed.**

Evidence:
- `LessonRecord.tsx:60-63, 86-91` prints "Nothing from these sources for this lesson yet: no who's-speaking taps, no attendance or points, and no transcript that this login can read." when all three parts are empty.
- The parts come from `useSessionClassReport.ts:33-37, 57-70`, whose `soft()` turns every error into `null`. Speaker marks, enrolments, attendance, points, transcripts and the monitor body (`.maybeSingle()`, which errors for a lesson recorded twice) all read as "none".
- With `quietWhenEmpty`, a single failed read also hides its part silently. "Each child" vanishes when the enrolment read fails.

Why it matters: contract rule 3, and the lead's check that nothing says "nothing was recorded" from an empty read. A teacher deciding whether to paste a transcript, or an admin checking attendance, is told there is none.

Fix:
- `useSessionClassReport` (its owner): return `failed: string[]` naming each source whose read errored.
- `LessonRecord`: for each failed source, one line "Attendance and points could not be read" with Retry (`q.refetch`). Print the all-empty sentence only when every source read succeeded.
- Until the hook changes, word the sentence so it does not claim absence: "Nothing from these sources is shown for this lesson: none was found, or this login could not read it."

Files: `src/components/lessonReports/LessonRecord.tsx`; `src/hooks/useSessionClassReport.ts` (owner, via the lead).

**[Major] 4. A search, a class filter or an open monitor report removes the section tab strip and the menu highlight. The page jumps up while the teacher types.**

Evidence:
- `navSections.ts:230-231`: a member without "?" is active only when `pathname === itemPath && !search`.
- This round put `?q=` and `?class=` on `/teacher/class-reports` and `?report=` on `/teacher/lesson-reports` (C1-LI status, line 7).
- The "Lesson reports" member's only `alsoOn` is `/teacher/lesson-report/*` (`navSections.ts:89`). "Lesson monitor" has none (`:91`).
- So with any of those parameters, `sectionOfPath` finds no section: `SectionTabs` returns null and the sidebar lights nothing.
- The screenshots show it, because the preview's address always carries a query. `li-list-1280.png` and `li-monitor-1280.png` have no active menu entry and no "Journal | Lesson reports | Lesson monitor | …" strip, while `li-lesson-1280.png` (matched by `/*`) has both (y=95-137).

Why it matters: the first letter typed in "Find a lesson" removes a 44 px strip above the page. Everything, including the search box, moves up under the teacher's fingers. The way back to Journal, Lesson monitor and Exam reports disappears. Clearing the search brings it back. Opening a monitor report does the same.

Fix (shared file: the lead):
- Give "Lesson reports" `alsoOn: ["/teacher/lesson-report/*", "/teacher/class-reports?*"]` and "Lesson monitor" `alsoOn: ["/teacher/lesson-reports?*"]` (the `?*` pattern exists, `navSections.ts:251`).
- Add reachability cases: `/teacher/class-reports?q=x&class=y` and `/teacher/lesson-reports?report=r` keep the section and its active tab.
- Check every other page that gained a query this round the same way.

Files: `src/lib/navSections.ts`, `scripts/pgtest/navigation-reachability.test.mjs`.

**[Major, carried from R2-AUTH item 14] 5. The reset page offers to change the password of whoever is signed in, even when the address says the link failed.**

Evidence:
- `ResetPassword.tsx:83-86`: any session from `getSession` sets `ready`.
- `:147`: `linkState = ready ? null : urlError ? …`, so `ready` wins over an expired or used link.
- The form never says which account it changes. A31 was not built this round (C1-AUTH-HOME status).

Why it matters: the brief's Authentication row requires "an expired one and a normal signed-in session" to be tested. On a shared family phone signed in as one parent, the other parent's expired link opens "Choose a new password" and changes the first parent's password.

Fix:
- When `urlError` is set, show the expired state whatever the session.
- When `ready` came only from `getSession` (no `PASSWORD_RECOVERY` event), show "You are signed in as <email>. This changes that account's password." above the form, with "Not you? Sign out".
- Add cases for both.

File: `src/pages/ResetPassword.tsx`.

**[Minor] 6. The strip's legend sentence contradicts the class rule.** "Striped kinds are the computer's, not a person's answer" (`SpeakerStrip.tsx:106`). But a lapel-only teacher line is the computer's (`lessonWorkspace.ts:586`) and is drawn solid `bg-hec-chart-1` (`speakerKinds.tsx:32`). Fix: say "Striped kinds and the teacher's lapel alone are the computer's", or stripe the lapel-only teacher runs. Also, the untimed list drops "(may not be speech)" for faded lines (`TranscriptPlayer.tsx:387-390`); add it as the timed rows do.

**[Minor] 7. The Recording region explains itself three times before the first line.**
- Under the strip: a kind legend with seconds, then a class list with seconds (`SpeakerStrip.tsx:93-117`).
- Above the transcript: a class legend with line counts, a grey/unsure caption, then a filter row with the same four counts (`TranscriptPlayer.tsx:313-337`).

Fix: make the filter row the class legend (each button keeps its mark, word and count; meanings go in a "What these mean" Disclosure), and drop the counts from `SpeakerClassLegend` here.

**[Minor] 8. The playhead redraws the whole workspace.** `useLessonAudio` lives at the top of `LessonWorkspace` (`:245`), so every position change (up to about 20 a second) re-renders every region, including SpeakerStrip's spans and the tabs. The head moves by `left` (`SpeakerStrip.tsx:86`); MOTION_SYSTEM s.6 says transform only. Fix:
- Pass the position to a small subscriber (or a store read by `useSyncExternalStore`) used only by the head, the time line and the transcript's marker.
- Draw the head as a full-width element moved with `transform: translateX(...)`.
- Memoise the strip's bands on `view`.

**[Minor] 9. Lesson page chrome on a phone.**
- The shell's section strip and the workspace tabs are two identical underline rows (`li-lesson-1280.png` y=95-137 and y=440-480).
- At 390 both rows are clipped, and only the inner one fades (`li-lesson-390.png` y=78-120, x≈440).
- "Rebuild" is a full-width filled primary on every region, including Recording, where Play is the task (`li-lesson-390.png` y=357-401 vs y=544-588).

Fix: on non-report regions, show Rebuild as the outline variant, or only on the Report region. Give the workspace tabs a distinct weight (sans semibold with a sunken track, say) so the two rows do not read as one menu.

**[Minor] 10. Voices repeats itself.**
- "Classroom validation … No synthetic benchmark is published to this page." is printed under every published region (`voiceKit.tsx:84-88, 131`).
- The publish time appears in the header and again in each region (`li-voices-1280.png` y=326 and y=662).
- The six links are bordered tiles with a status word and no link cue (`VoiceSectionLinks.tsx:48-61`); after a jump there is no way back to them.

Fix:
- Say the basis once under the page header and keep the per-region facts to state, sample and age.
- Add a trailing chevron to each link tile.
- Add a "Regions" link at each region's end (or a sticky compact link row at lg).

**[Minor] 11. Two freshness words the data does not support.**
- Health reads "Out of date" in warn tone when the engine's last run is over 7 days old (`voiceAdmin.ts` `DEFAULT_STALE_HOURS`, health diagnostic). In a holiday week with no recorded lessons, a quiet engine is not out of date.
- The Enrolment link takes its state from the snapshot (`fromSnapshot(!!enrolList)`), while its consent list is counted live, so it can say "Not reported" over a current list.

Fix:
- Health: call it stale only when a lesson was recorded after the last run; otherwise say "Last run 8 days ago", neutral.
- Enrolment: take the state from the consent list ("Counted live") and give the published seconds their own age in the facts line.

**[Minor] 12. The Voices failed state prints a migration path and the raw database message** (`VoiceObservatory.tsx:96-101`). This is the R2 13c spirit. Fix: "The voice figures could not be read. Try again; if it keeps failing, tell the developer." Put the database message in a "Details" disclosure, and move the setup instruction to docs.

**[Minor] 13. The gold mark is pale on paper and heavy to load.** The brass of `/images/hec-mark-gold.png` is about 1.6:1 on `hec-paper` (`auth-1280.png` x=64-115, y=65-110; `auth-390.png` y=25-62). Its arc tagline "Learning, an endless journey to perfection" is illegible at 40-48 px. It is a 60 KB, 480 px PNG on the loader that every lazy route passes through (`SchoolMark.tsx:20`). Fix: a paper variant in `hec-brass` (text-strength) without the tagline, about 128 px wide (a few KB) or an SVG. Keep the current file for dark and the TV.

**[Minor] 14. The identity changes at the door, and a few account strings lag.**
- After sign-in the shell shows the green `/favicon.jpg` disc (`Layout.tsx:213, 292, 299`; `HomeGreeting.tsx:67`; top-left of every `li-*-1280.png`).
- The account menu's trigger is English-only Title Case, "Change Password" (`ChangePassword.tsx:93-96`), while its dialog is now bilingual in sentence case.

Fix (lead, C1-AUTH Needs the lead 5): `SchoolMark` in the shell; the trigger as "Change password" with its Vietnamese in the tooltip.

**[Minor] 15. The public feedback form is not on the front door's patterns.**
- Its own `<img src="/reception-tv/assets/logo-gold.png" className="h-20">` with no name (`ReceptionFeedback.tsx:54`): the same picture from a second URL, in another lockup.
- The English question exists only as the textarea's placeholder, with the Vietnamese under the field (`:117-121`), so the English disappears on the first keystroke.
- "Send Gửi" inline and "·"-joined bilingual errors (`:38, 46, 171-175`), where the front door stacks them.
- The selected "I am a…" pill is filled `bg-hec-action`, like Send (`feedback-390.png` y=672-735 and 784-832).
- No `<main>`; no `aria-invalid` on the message.

Fix:
- Use `SchoolName`.
- Put the question as label plus Vietnamese label above the field (`BiLine`).
- Stack the button's Vietnamese.
- Show the selected pill as an ink outline with a check.
- Wrap the form in `<main>`.

**[Minor] 16. Pilot reader details.**
- "Not linked to a lesson: read here" is grey caption text in the place where linked rows have a link, and it is not pressable (`TeacherLessonReports.tsx:109-113`). Make it part of the row's button label, or a link that opens the report.
- Rows do not name the class (`:98`).
- "All monitor reports" pushes a history entry (`:45`), so browser Back afterwards reopens the report. Use `replace` or `navigate(-1)` when the report was opened from the list.
- Loading is a spinner with "Opening…" (`:139`), not a shaped skeleton.
- The page's privacy line still says "Reports are deleted 30 days after the lesson" and "the school laptop" (`lessonMonitor.ts:18, 30`), while the workspace reads `report_days` (1-30) and the monitor now runs on the VM. Those are the owner's words; ask the owner to rule.

**[Minor] 17. Smaller workspace and list items.**
- The search placeholder is cut: "Class name or date, e.g. 2026-1" (`li-list-1280.png` x=449-669, y=380; `li-list-390.png` y=361). Use "Class or date" with the example in a helper line.
- ISO dates on the list, the workspace header and the monitor rows (`li-list-1280.png` y=620; `li-lesson-1280.png` y=337). Use the `day()` format used by Voices ("29 Nov 2026"), and keep ISO matching in search.
- Who spoke keeps two headings (h2 "Name the voices", then VoiceGroups' sans h3), and the frame restyles another team's markup through `[&>section]` / `[&_[data-voice-group]]` selectors (`LessonWorkspace.tsx:79-83`). This breaks silently if that root changes. Take the `flat` / `headingAs` props from the VoiceGroups owner (C1-LI Needs the lead 6).
- `LessonRecord`'s `EMPTY` is dead code: its only caller passes `quietWhenEmpty`. Its parts still use shadcn `Badge` / `Button`, `text-sm` / `text-xs` and `font-mono` (`LessonRecord.tsx:4-5, 25, 97-203`).

## 4. Genuinely good: keep it

- **Truth in the player:**
  - The position is the element's `currentTime`.
  - A seek moves the head at once and pauses the old part while the new one downloads.
  - `cue()` places a link's moment with nothing played or downloaded.
  - Without playable audio, a link only marks its line, dashed, with "nothing moves".
  - Deleted, no audio, loading and unreadable each get their own sentence. Unreadable has Retry, and is never "no audio".
- **Timestamps:**
  - Lines with no start time are listed apart, with "no time", never sought or highlighted.
  - Missing end times are counted and said.
  - Pasted transcripts without times say they cannot follow the recording.
- **`speakerClassOf` is one pure rule with a suite**, and the filter finds the computer's suggestions to answer. "Answer this voice" appears only for groups Who spoke can still answer, and opens that group with focus on its first answer.
- **Return paths:** `backTargetOf` accepts only the two list paths (with their query) and labels Back by origin. The list keeps search and class in the URL. The monitor keeps the open report in `?report=`.
- **Per-child speaking seconds stay staff-only.** They are labelled "Matched by voice (the computer's, not confirmed)"; unattributed time is "not known"; time over the teacher is "overlapping, counted for no child". No family or student import exists. No waveform is drawn: the strip says it is line runs, not levels.
- **Voices states:**
  - Missing, stale, populated, live and static each have an icon and a word.
  - Each region gives its sample in words, its source and basis, and its staleness rule.
  - "No synthetic benchmark is published to this page" is honest.
  - The chart periods move through the kit's data transition and are still at "off".
- **Front door:**
  - `?next=` is re-checked by the same `oauthReturnPath` on the claim page. A refused value is not carried, so a claim never lands off-site or on "/".
  - The claim's success steps are said only after the server's yes, in a status region separate from the failure alerts.
  - One `SchoolMark` keeps its space if the picture fails, so offline and error screens still say whose app this is.
  - The change-password dialog is bilingual with failures in place; a late answer after closing is said once as a toast.
  - The not-found page waits for the session before choosing its sentence.
- **The report body is read once**, with the opened mark unchanged: same rpc, same condition, only while `first_opened_at` is null.

## 5. What I could not judge

- **Below the fold:** every capture is one viewport, so I did not see the transcript, its legends and filter, "Answer this voice", Who spoke, Processing, "What was recorded", the compact phone bar, or the lower Voices regions and chart. All judged from code.
- **Dark mode:** none for the workspace, the list, Voices, the 404 or the feedback form. Only `auth-dark-390.png` was supplied.
- **Not captured:** the loader, offline and error-boundary screens at any width, and the claim's success and failure states.
- **Motion:** code only; reduced motion was forced in every capture.
- **Audio:** real playback across parts (Major 1 is from code; the preview's audio is synthetic silence) and the OS or headset pause path.
- **Reset flows:** recovery links (valid, expired, signed-in), since the preview cannot produce them.
- **Other:** 200% zoom, and Vietnamese quality (the new keys are `draft: true`).

## 6. To reach the bars

- **Workspace (95):**
  - Fix Majors 1-3. That lifts Functional to 4-5.
  - For Performance: Minor 8 (position isolated, head moved by transform).
  - For Consistency: one date format, and LessonRecord on Aurelia parts.
  - Minor 7 lifts hierarchy toward 5.
  - Capture the transcript and Who spoke at 390 and 1280, light and dark, so craft can be judged where the work happens.
- **List and pilot (90):**
  - Major 4 (nav `alsoOn`).
  - Minors 16 and 17 (class names on monitor rows, history, dates, placeholder).
  - Pilot loading and "gone" states on Aurelia primitives.
- **Voices (95):** most of the weight at 5 means:
  - Minors 10-12: say the basis once, freshness words only where the data supports them, no migration text.
  - A visible link cue and a way back to the region list.
  - A dark capture.
- **Sign-in (92):** Major 5, the paper variant of the mark (Minor 13) and the shell mark (Minor 14).
- **System and feedback (92):**
  - Minor 15 (one lockup, labels above fields, stacked bilingual button, outline selection).
  - Captures of the loader, offline and error screens at 390 and in dark.
