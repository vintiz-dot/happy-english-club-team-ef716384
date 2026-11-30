# R6-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 6 (after corrective round C2)

Reviewer: independent and read-only. I built none of this. I read the code in the `aurelia-cont` worktree at `16398b7a` (= `800907af` plus docs) and diffed against `b638596b`, the HEAD that R5 reviewed. The commits in scope:

- `6c81e2ef`: merge of `aurelia/c2-li-auth`
- `a84f0f41`: the lead's change to `useSessionClassReport`, which adds the `failed` list
- `70e15eb0`: play-start type narrowing
- `4ddd7818`: navigation `alsoOn`

Screenshots are in `scratchpad\aurelia-cont-shots\r6\li\` and `...\r6\auth\`, compared with `...\r5\`. They use made-up data with reduced motion forced. The 390 px shots are a phone frame, and every capture is one viewport tall.

**I judged motion from the code; I did not see it.**

I ran the four permitted suites, all green:

| Suite | Passed | Failed |
|---|---|---|
| `lesson-workspace.test.mjs` | 526 | 0 |
| `voice-admin.test.mjs` | 146 | 0 |
| `signup-form.test.mjs` | 19 | 0 |
| `lesson-report-navigation.test.mjs` | 3 | 0 |

Nothing else was run.

Two of the new captures do not show the state they are named for. Both are byte-identical to their normal twins (same MD5):

- `auth-reset-failedlink-390.png` = `auth-reset-390.png`. It shows the form, not the expired state.
- `li-lesson-recordfail-1280.png` = `li-lesson-1280.png`. It is the teacher view, with "What was recorded" below the fold.

So Majors 3 and 5 are judged closed **from code only** (see section 5).

## 1. Verdicts

- Lesson workspace (`/teacher/lesson-report/:id`): **79/100 - NEEDS REFINEMENT** (R5 77, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **82/100 - NEEDS REFINEMENT** (R5 77, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **85/100 - NEEDS REFINEMENT** (R5 82, bar 95)
- Sign-in, reset, claim: **85/100 - NEEDS REFINEMENT** (R5 86.6, bar 92)
- System screens and the public feedback form: **83/100 - NEEDS REFINEMENT** (R5 79, bar 92)

C2 did what its status file says, and did it carefully. All five R5 Majors are closed in code:

- The player continues across parts.
- A guess reads "Maybe Zoe (computer's guess)".
- A failed read is said as failed.
- The section strip stays lit when the address has a query.
- A failed reset link shows as expired whatever the session.

Three things keep every interface below its bar:

1. **A new Major.** The workspace opens on its Report region, where the teacher builds, edits and approves. That region is still the pre-Aurelia editor, and no round has captured it.
2. **Carried partial Minors.** The playhead still re-renders the whole workspace. The phone still shows two identical tab rows. The mark is still pale. The shell still shows the green disc.
3. **A small regression on the reset page.** The new account panel pushes the form's submit out of the first phone viewport.

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** chips now carry their class in words, Rebuild is outline (`li-lesson-1280.png` x=1047-1167, y=343-387), and "What was recorded" is on Aurelia parts.<br>**Against:** the shell strip and the workspace tabs are still two identical underline rows (y=95-137 and y=437-478). The Report region, the page's default, was not seen (Major 1). |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:** one legend above the transcript, as the filter row (`TranscriptPlayer.tsx:313-347`).<br>**Against:** under the strip, the same seconds are still said three times: the kind legend, the "Line time by kind: …" sentence, then the class list (`SpeakerStrip.tsx:112-140`). In the Report region, approval sits at the end of about 14 bordered cards, with its problems listed only there (`TeacherLessonReportReview.tsx:400-410`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** the head moves by `transform: translateX` (`SpeakerStrip.tsx:101-105`). The cross-fade runs at `duration-hec-tab` and is off at level off. Smooth scroll happens only at "full".<br>**Against:** the Report region and VoiceGroups use `Loader2 animate-spin` (MOTION_SYSTEM s.7 lists spin). The transcript's `<details>` chevron honours only the OS reduced-motion setting, not the app's Calm / Off. |
| Functional completeness | 15 | 4 | 12.0 | **Good:** R5 Majors 1-3 are fixed in code.<br>**Against:** "Absent" is a neutral outline badge in the editor (Major 1). The record's alert names reads it never shows (Minor 3). The office's source line says "lesson monitor no" (Minor 4). A refused Play is worded as deleted audio (Minor 5). |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged and strong: `?t=`, `?group=`, a Back labelled by origin, and "Copy a link to 4:32". The section strip now stays lit. |
| Responsive behaviour | 8 | 4 | 6.4 | **Against** (`li-lesson-390.png`):<br>- Two clipped tab rows, and only the inner one fades (y=78-120, y=437-477).<br>- Rebuild is still a full-width control above Play on every region (y=357-401).<br>- The assistant button covers the strip's description (y=772-828). |
| Accessibility | 7 | 4 | 5.6 | **Good:** visible chip words, plus sr-only notes saying who confirmed a name; `aria-current`; labelled time buttons.<br>**Against:** no skip past a long transcript. In "Who spoke" (VoiceGroups), the correction controls are under 44 px: `select min-h-9`, inline Play buttons (Minor 12). |
| Performance | 5 | 3 | 3.0 | **Good:** the bands are memoised.<br>**Against:** the position state still sits at the top of `LessonWorkspace` (`:245`), and `play` is re-created on every tick (`useLessonAudio.ts:347`). VoiceGroups gets a new `play` arrow every render (`LessonWorkspace.tsx:514`), so its whole list re-renders about 20 times a second while a voice plays. |
| Design consistency | 5 | 2 | 2.0 | The default region is a different system: shadcn `Badge` / `Button` / `Select`, `text-sm` / `text-xs`, `font-mono`, raw `text-amber-700`, `window.confirm` (Major 1). The approval badge uses `toLocaleString()` beside "29 Nov 2026". `<details>` is used where the kit has `Disclosure`. VoiceGroups is still restyled from outside (`LessonWorkspace.tsx:79-83`). |
| **Total** | | | **79.0** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** the placeholder is no longer cut (`li-list-1280.png` y=441); readable dates; monitor rows name the class (`li-monitor-1280.png` y=511, 575).<br>**Against:** the pilot still ends in legacy bordered cards (y=672-900). The list's left edge (x=400) differs from the workspace and monitor (x=336) under the same strip (x=252) (Minor 10). |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:** "Ready for you to review (1)" comes first.<br>**Against:** at 390, the first actionable card starts at y=690, under a five-line description and two filters (`li-list-390.png`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** the strip no longer jumps while typing; live count; search kept in the URL; "All monitor reports" goes back over the entry it opened (`TeacherLessonReports.tsx:52-62`); a skeleton instead of a spinner. |
| Functional completeness | 15 | 4 | 12.0 | **Good:** every state is said; a gone report is an Aurelia empty state.<br>**Against:** the privacy line still says "the school laptop" and "deleted 30 days after the lesson" (`li-monitor-1280.png` y=387-409), which may no longer be true. That is the owner's ruling, still pending. |
| Navigation and discoverability | 10 | 5 | 10.0 | R5 Major 4 is fixed (`navSections.ts:89-91`). Both captures show the strip and the lit "Class notes & reports". |
| Responsive behaviour | 8 | 4 | 6.4 | Filters stack and the example fits. The assistant button sits on the review card's chevron (`li-list-390.png` x≈396, y≈766). |
| Accessibility | 7 | 4 | 5.6 | The unlinked note is now inside its button; the workspace link has a class-named sr-only label. Nothing exceptional. |
| Performance | 5 | 4 | 4.0 | Class names come from the pilot classes already read; no new query. |
| Design consistency | 5 | 4 | 4.0 | "New" is a StatusBadge; dates match Voices. The pilot keeps shadcn `Button` / `Input` and the `card` sections. |
| **Total** | | | **82.0** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** the basis is said once (`li-voices-1280.png` y=380-470), tiles have a chevron cue, and region facts show state, sample and age.<br>**Against:** the Privacy tile alone wraps "From the / code" (x=1081-1180). The basis paragraph floats between the header and the tiles with no heading. |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:** the publish time is said once and each region gives an age.<br>**Against:** on a phone, the first viewport is description, Refresh, basis and tiles. The verdict "Is it meeting its bar?" is below the fold (`li-voices-390.png`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | `DataReveal` runs once; chart periods use `chartTheme().animationProps`; "Back to the regions" scrolls smoothly only at "full", and focus follows (`VoiceSectionLinks.tsx:36-52`). |
| Functional completeness | 15 | 5 | 15.0 | **Good:**<br>- Missing, stale, populated, quiet, live and static each have a word and a basis.<br>- A quiet engine reads "No recent run", neutral (`voiceAdmin.ts`).<br>- Enrolment is "Counted live", with the published seconds' own age, and warns when they are stale (`voiceKit.tsx:90-93`).<br>- The failed state names no migration and keeps the database's message behind "Details". |
| Navigation and discoverability | 10 | 5 | 10.0 | Six tiles, `#voice-*` deep links, and "Back to the regions" after every region. |
| Responsive behaviour | 8 | 4 | 6.4 | The full-width outlined Refresh is still the first control on a phone (y=380-423), which was R5's "against". The assistant button covers the Privacy tile's chevron (y=776-828). |
| Accessibility | 7 | 4 | 5.6 | **Good:** `nav` with a label, focusable regions.<br>**Against:** six identical "Back to the regions" links. A down-chevron reads like a disclosure, not a jump. |
| Performance | 5 | 4 | 4.0 | One rpc; the diagnostics are memoised per read. |
| Design consistency | 5 | 4 | 4.0 | Aurelia throughout. "Details for the developer" is a bare `<details>`. |
| **Total** | | | **85.0** | |

### Sign-in, reset, claim (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** sign-in and claim are unchanged and well composed (their captures are byte-identical to R5).<br>**Against:** the mark is still pale on paper (`auth-1280.png` x=64-115). The reset page's new sunken panel holds eight lines of text (`auth-reset-390.png` y=265-550). |
| Information hierarchy and usability | 15 | 4 | 12.0 | Reset regressed. At 390, the first field starts at y=625 and the submit is below the fold; in R5's capture it was at y=550-620. The "Not your account?" guidance shows even after a genuine link, where the session is the link's own account (Minor 2). |
| Animation and interaction (code) | 15 | 4 | 12.0 | The claim's success steps come only after the server answers. Press compression is the shared Button's `motion-safe:active:scale-[0.98]`, which honours the OS reduced-motion setting, not the app's Calm / Off, and snaps rather than easing. |
| Functional completeness | 15 | 5 | 15.0 | **R5 Major 5 is fixed in code:**<br>- `urlError` wins over any session (`ResetPassword.tsx:157`).<br>- The account is named from the sessions the existing calls already return (`:78-93`).<br>- No new auth call and no sign-out.<br>- The URL's own text is never shown (`:39-51`).<br>Not seen: the capture is wrong (section 5). |
| Navigation and discoverability | 10 | 5 | 10.0 | `?next=` is still checked and carried; a failed link on a signed-in device offers the way home. |
| Responsive behaviour | 8 | 4 | 6.4 | Sign-in and claim keep everything in the first 390 viewport. Reset no longer does. |
| Accessibility | 7 | 4 | 5.6 | The failed-link state is `role="alert"`; the e-mail wraps (`BiLine` has `break-words`). |
| Performance | 5 | 4 | 4.0 | A 60,544-byte PNG for a 40-48 px mark. |
| Design consistency | 5 | 4 | 4.0 | **Good:** the "Change password" trigger is fixed (`ChangePassword.tsx:94-99`).<br>**Against:** the shell still shows `/favicon.jpg` after sign-in (`Layout.tsx:213,292,299`; top-left of every `li-*-1280.png`). |
| **Total** | | | **85.0** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** the feedback form uses the school's lockup, stacked EN/VI, an ink-outline choice with a check, and Send as the only filled control (`feedback-390.png`, `feedback-1280.png`). The 404 is unchanged and good.<br>**Against:** the pale mark. |
| Information hierarchy and usability | 15 | 5 | 15.0 | The question is now a bilingual label above the field. The 404 says the next step before the button. |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:** no spinner on Send; the loader fades over 140 ms.<br>**Not seen:** loader, offline and error screens. |
| Functional completeness | 15 | 4 | 12.0 | **Good:** success shows only after the insert answers, and the insert row is byte-identical (suite).<br>**Against:** "I am a…" arrives already set to Parent, so a visitor who skips it is stored as a parent (Minor 8). |
| Navigation and discoverability | 10 | 4 | 8.0 | Unchanged from R5. |
| Responsive behaviour | 8 | 4 | 6.4 | Sticky Send on the phone. Loader, offline and error are still not captured. |
| Accessibility | 7 | 4 | 5.6 | **Good:** `<main>`, `aria-invalid`, stacked errors in `role="alert"`.<br>**Against:** a single choice built as four `aria-pressed` toggles, not a radio group. Focus is lost when the form unmounts on success. |
| Performance | 5 | 4 | 4.0 | One mark file now, but it is 60 KB. |
| Design consistency | 5 | 4 | 4.0 | On the front door's patterns now, except the radio semantics. |
| **Total** | | | **83.0** | |

## 3. R5 finding -> state

| R5 finding | State in R6 | Evidence |
|---|---|---|
| Major 1: playback stops at the end of the first part | **Fixed in code; not seen** | A callback ref holds the element in state, and listeners are bound per element (`useLessonAudio.ts:116-122, 388-413`). One pure rule, `mediaEventReaction`, decides each event, and `playFrom` decides where Play starts (`lessonWorkspace.ts:1130-1167`). I walked through end-of-part, a headset pause, a pause while loading and the last part ending: all correct. The suite tests the rule, but checks the binding only by matching source text (Minor 6). |
| Major 2: a guess is printed as the child's name | **Fixed** | `CHIP_WORDS` produces "Maybe Zoe (computer's guess)", "Teacher (lapel, not confirmed)" and "A child at mic 2 (not named)" (`lessonWorkspace.ts:607-625, 776-786`). The chip shows the words (`speakerKinds.tsx:86-106`). VoiceGroups still says "Sounds like Zoe?", which is a question. |
| Major 3: "What was recorded" says none when its reads failed | **Fixed in code; not seen** | `soft()` names each failure (`useSessionClassReport.ts:36-45`). `recordPartStates` tells failed, empty and unknown apart (`lessonWorkspace.ts:1228-1247`). LessonRecord gives one alert with Retry, and each part says it "could not be read" (`LessonRecord.tsx:68-81, 134-157`). The recordfail capture is the teacher's normal view. Leftovers: Minors 3 and 4. |
| Major 4: a query removes the strip and the menu highlight | **Fixed, seen** | `navSections.ts:89-91` (`4ddd7818`). `li-list-1280.png` and `li-monitor-1280.png` show the strip and the lit menu entry. |
| Major 5: reset changes whoever is signed in | **Fixed in code; not seen** | `ResetPassword.tsx:157` (`urlError` first), `:161-189` (the way on when signed in), `:276-291` (the account named). The failed-link capture shows the form. New Minor 2 is on its hierarchy. |
| Minor 6: legend sentence contradicts the class rule | **Fixed** | `SpeakerStrip.tsx:125-129`; untimed lines say "(may not be speech)" (`TranscriptPlayer.tsx:400`). |
| Minor 7: the region explains itself three times | **Partly fixed** | The transcript side is done (`TranscriptPlayer.tsx:313-347`). Under the strip, the kind legend with seconds, the same seconds as a sentence, and the class list with seconds remain (`SpeakerStrip.tsx:112-140`). |
| Minor 8: the playhead redraws the workspace | **Partly fixed** | Bands are memoised and the head moves by transform. Isolating the position is not done (C2 Needs the lead 8). |
| Minor 9: lesson chrome on a phone | **Partly fixed** | Rebuild is outline. It is still full-width above Play on every region. The two identical, clipped tab rows remain (`li-lesson-390.png`). |
| Minor 10: Voices repeats itself | **Fixed** | `BASIS_NOTE` said once, ages instead of a second publish time, chevrons, "Back to the regions". |
| Minor 11: two freshness words without basis | **Fixed** | The `quiet` state; Enrolment `live` with its `published` age and a warning when stale. |
| Minor 12: Voices failed state shows a migration and the raw message | **Fixed** | `VoiceObservatory.tsx:96-113`. A command line remains on the stale path (new Minor 7). |
| Minor 13: the gold mark is pale and heavy | **Open** | `auth-1280.png` is unchanged; still a 60,544-byte PNG (C2 Needs the lead 4). |
| Minor 14: the identity changes at the door | **Partly fixed** | The trigger reads "Change password", with Vietnamese in the tooltip. The shell still shows `/favicon.jpg`. |
| Minor 15: the feedback form is off the front door's patterns | **Fixed** | `ReceptionFeedback.tsx`; `feedback-390.png`, `feedback-1280.png`. |
| Minor 16: pilot reader details | **Fixed, except the owner's privacy line** | Rows name the class; the unlinked note is inside the button; the history is right; skeleton; empty state. The privacy line still says laptop and 30 days (owner). The legacy cards remain. |
| Minor 17: smaller items | **Partly fixed** | Dates and the placeholder are fixed; LessonRecord is on Aurelia and `EMPTY` is gone. Still open: VoiceGroups' second heading and the selector frame (`LessonWorkspace.tsx:79-83, 508-516`), and `toLocaleString()` on the approval badge. |

## 4. Findings, most severe first

No Blocker.

**[Major] 1. The region the workspace opens on is still the pre-Aurelia editor, and no round has seen it.**

The Report region is where the teacher builds, edits and approves, and approval is what sends the report to families.

Evidence, in `src/pages/TeacherLessonReportReview.tsx`:

- **Old component set:**
  - shadcn `Badge`, `Button`, `Checkbox`, `Input`, `Select` and `Textarea` (`:6-11`).
  - "Staff only" is a `Badge … text-xs` (`:51-53`).
  - Type is `text-sm`, `text-xs` and `font-mono` throughout (`:190-405`).
- **Cards inside cards.** Every block is a bordered `card` through a local `Section` (`:42`, `:55-66`). The items inside those blocks are bordered again (`:75`, `:221`, `:267`, `:293`, `:342`, `:385`).
- **House rules:**
  - "Each child" shows attendance as `<Badge variant="outline">{s.attendance}</Badge>` (`:298`). "Absent" is therefore neither red nor marked. LessonRecord does it right (`LessonRecord.tsx:214`).
  - `text-amber-700` is a raw palette class (`:340`; contract rule 2).
- **Interaction:**
  - Build and Approve ask through `window.confirm` (`:142-144`, `:156`).
  - `Loader2 animate-spin` appears in four places (`:194`, `:406`, `:442`, `:449`); MOTION_SYSTEM s.7 forbids spin.
  - The server's raw `row.error` is printed to the teacher (`:196`, `:204`).
  - Loading is a one-line "Loading…" (`:190`), not a skeleton.
- **Not captured.** Every `li-lesson-*` capture in R5 and R6 is `view=recording`.

Why it matters:

- The brief's Lesson Intelligence row makes approval one of the workspace's own actions ("correct a suggestion, save, reload and check approval"), and this is the step that reaches families.
- The page's own comment says the editor "is the main task" (`LessonWorkspace.tsx:41`).
- A flagship at 95 cannot open on a different design system with a broken house rule.

Fix (presentation only; the state, `buildApproval` and both mutations stay unchanged):

- Replace the local `Section` / `card` with Aurelia `Section` (a hairline, no card). Turn per-item boxes into hairline rows.
- `StatusBadge` for "Staff only", for attendance (`tone="danger"` with the word for Absent, as in LessonRecord), and for points and work.
- hec type sizes; tabular `mmss` without `font-mono`; `hec-warn` in place of `text-amber-700`.
- `SkeletonCard` while the draft loads.
- A failed build as `ErrorState`, with the server's words behind a "Details" disclosure.
- Words instead of spinners ("Building the draft…", "Approving…") with `aria-busy`.
- A named Radix AlertDialog for Approve. It states what goes out ("N children's parts, the class part, the review quiz as homework") and focuses Cancel. Use the same dialog for Rebuild when there are edits.
- On a phone, a sticky approval bar that shows the problem count and jumps to the first problem.
- Capture `view=report` at 390 and 1280, light and dark, in four states: no draft, a draft with problems, ready, and approved.

File: `src/pages/TeacherLessonReportReview.tsx` (LessonReportEditor), through its owner and the lead.

**[Minor] 2. Reset: the account panel shows on every recovery and pushes the task out of the first phone viewport.**

Evidence:

- `ResetPassword.tsx:276-291` renders the panel whenever `ready`.
- In `auth-reset-390.png` the panel fills y=265-550, the first field starts at y=625, and the submit is below the fold. R5's `auth-reset-390.png` had the submit at y=550-620.
- After a genuine link (the `PASSWORD_RECOVERY` branch, `:78-82`) the session is the link's own account. "Not your account? … open your reset link again" cannot apply there, and a recovery link is single-use anyway.

Fix:

- Keep a `fromRecovery` flag, set in that branch.
- When it is true, show one line under the heading: "For <e-mail>", with its Vietnamese.
- Show the full panel only when `ready` came from `getSession` alone, as R5 asked.
- Hold the submit in the first 390 viewport in the recovery case, and add a case to the suite.

File: `src/pages/ResetPassword.tsx`.

**[Minor] 3. The record's alert names reads it never shows.**

`useSessionClassReport.ts:65` reports `plan` into `failed`. `LessonRecord.tsx:134-137` then prints "Could not be read: the lesson plan. What is shown below may be incomplete" with Retry, but LessonRecord renders no plan.

Why it matters: a missing grant on `session_lesson_plans` (AGENTS: tables without explicit grants answer as missing) would put a red alert on every lesson's Recording region, about something not on the page.

Fix: in `recordPartStates`, or where LessonRecord calls it, keep only the sources the record renders. Word `approved` / `draft` / `notes` as "the report's notes on each child", and drop `plan`. Add a case.

Files: `src/lib/lessonWorkspace.ts`, `src/components/lessonReports/LessonRecord.tsx`.

**[Minor] 4. The office's source line says "lesson monitor no" when the office cannot read monitor reports.**

`LessonRecord.tsx:279-286` prints `found(d.sources.monitor, "monitor")` for an admin. RLS returns no row to the office by design, which the same page says above it: "The office cannot, by design." (`speakerKinds.tsx:137-138`, `LessonWorkspace.tsx:139, 456-458`).

Fix: for an admin, print "lesson monitor: only the lesson's teacher can open it" in place of yes / no.

File: `src/components/lessonReports/LessonRecord.tsx`.

**[Minor] 5. A Play the browser refuses is worded as deleted audio.**

Every rejection of `a.play()` becomes `AUDIO_WORDS.failed`, "Its audio may already have been deleted" (`useLessonAudio.ts:88, 256-262, 339-343`). That includes a `NotAllowedError`. The first Play downloads before it plays (`:231-247`), so the `play()` call runs outside the tap, which strict mobile browsers can refuse. The catch also clears the loaded part, so the next press downloads again. I could not test this on a device. The pilot's `usePlayer` has the same shape.

Fix:

- Tell `NotAllowedError` apart: "The browser held the sound back. Press Play again." Keep the part loaded.
- Keep the "deleted" wording for download and decode failures only.
- Optionally prime the element with a muted `play()` inside the tap.

File: `src/hooks/useLessonAudio.ts`.

**[Minor] 6. The suites hold the two biggest fixes by source text, not behaviour.**

- `lesson-workspace.test.mjs:694-699` matches the callback ref and the binding with regexes.
- `signup-form.test.mjs:26-41` does the same for the reset decision order.

A refactor that keeps those strings but breaks the behaviour still passes. Fix (the lead's scripts):

- Render `useLessonAudio` with the `<audio>` mounted after the first render, fire `ended` and `pause`, and assert the next part loads and the status.
- Render `ResetPassword` with `?error=` and a stubbed session, and assert the expired heading and no form.

**[Minor] 7. Voices still prints a command line on the stale / missing path.**

`VoiceObservatory.tsx:118-125`: "run `voice_admin.py publish` on the lesson monitor's computer". This is the spirit of R5 Minor 12, on another path.

Fix: "The lesson monitor publishes them after each run. If none arrives, tell the developer." Move the command to the docs.

**[Minor] 8. The feedback form answers "I am a…" for the visitor.**

- `relation` starts at `"parent"` and resets to it (`ReceptionFeedback.tsx:55, 124`).
- `feedback-390.png` y=625-685 shows Parent already chosen.
- The insert (`:73`) stores it for anyone who skips the question.
- The group is four `aria-pressed` toggles (`:168`).

Fix:

- Start with nothing chosen. On Send with none chosen, either ask in place, or send the existing `"other"` value. Check the column's constraint first; that is a data change, so it goes through the owner.
- Mark the group up as `role="radiogroup"` with `role="radio"` and `aria-checked`.

**[Minor] 9. The assistant's round button sits on content at 390.**

- `li-lesson-390.png` y=772-828: over the strip's description.
- `li-list-390.png`: on the review card's chevron.
- `li-voices-390.png`: on the Privacy tile.

Fix (shell, the lead): below `lg`, reserve bottom padding equal to the button's height plus 16 px on these pages, so the last row can scroll clear of it.

**[Minor] 10. The left edge moves between the section's three pages.**

- List content starts at x=400 (centred reading column).
- The workspace and the monitor start at x=336.
- The shell strip starts at x=252.

See `li-list-1280.png`, `li-lesson-1280.png` and `li-monitor-1280.png`. Fix: one `Page` variant and one alignment for the three tabs of this section.

**[Minor] 11. Dates and examples.**

- The approval badge uses `new Date(approved_at).toLocaleString()` (`TeacherLessonReportReview.tsx:432`): browser-locale format beside "29 Nov 2026".
- "Homework set today" prints a raw ISO `due_date` (`:376`).
- The search example "e.g. Flyers or 28 Nov" names a preview class (`TeacherClassReports.tsx`). Derive it from the teacher's first class.

Fix: use `when()` / `lessonDay()` for the dates.

**[Minor] 12. "Who spoke": the correction task's controls are under 44 px.** (VoiceGroups, the lesson monitor's file, as framed by the workspace.)

- "Another child…" is `min-h-9` (`VoiceGroups.tsx:130`).
- The per-span and per-line Play buttons have no minimum height (`:86-90`, `:98-101`).
- Saving shows a spinner (`:121`).

This is the brief's "correct a suggestion" step. Fix (its owner, via the lead): `min-h-hec-target` on the select and the Play buttons; "Saving…" in words. Also add the `flat` / `headingAs` props, so the workspace can drop `VOICE_GROUPS_FRAME` and the second heading (R5 Minor 17).

**Carried, still open:**

- R5 Minor 7 (rest): strip triple-statement.
- R5 Minor 8 (rest): position isolation.
- R5 Minor 9 (rest): two identical tab rows; Rebuild above Play.
- R5 Minor 13: paper mark.
- R5 Minor 14 (rest): shell mark.
- R5 Minor 16: privacy line, owner.
- R5 Minor 17 (rest): VoiceGroups frame.

The fixes as R5 wrote them still apply.

## 5. Genuinely good: keep it

- **The player's truth in one place.** `mediaEventReaction` and `playFrom` are pure rules with cases. The status follows the element, not the last button pressed. A pause during a download abandons it. The end of the last part restarts at 0:00. A part that broke mid-play reloads on the next Play.
- **Chip words in one table.** `CHIP_WORDS` / `chipWords`: a bare name only for a person's answer or tap. Screen readers also hear who confirmed it. The suite asserts the visible text.
- **Failed, empty and unknown are three different sentences.** `recordPartStates` withholds "nothing from these sources" when any read failed. While the hook could not report failures, the page hedged rather than claim absence.
- **The reset decision order.** A provider-reported failure wins. None of the address's words is shown (anyone can write `error_description`). The account comes from existing calls. Nothing signs anyone out.
- **Voices.** The basis is said once; the quiet engine is neutral; the live list carries the published seconds' own age; every region leads back to the list; the failed state hides the database's words behind "Details".
- **Small things done right.** `lessonDay` reads the stored calendar date with no time zone. The pilot's "All monitor reports" uses a history-state mark that survives Back and Forward. The feedback form's insert is byte-identical, held by the suite.

## 6. What I could not judge

- **Two captures do not show their states.**
  - `auth-reset-failedlink-390.png` is byte-identical to `auth-reset-390.png`. By code, `?error=…` shows the expired state, and the preview keeps the query (`preview/visual-ux/main.tsx:36-41`). The phone frame passes the page's query in `q` (`phone.html`); if that value is not URL-encoded, the `&error=` parts go to the frame instead of the page.
  - `li-lesson-recordfail-1280.png` is byte-identical to `li-lesson-1280.png`. It is the teacher's view, and "What was recorded" is below the fold. The recipe asks for `viewer=admin`.
  - Re-capture both (`q` URL-encoded; scroll to "What was recorded") before Majors 3 and 5 count as seen.
- **Never captured:**
  - The Report region (Major 1).
  - Below the fold: the transcript, the chips, "Who spoke", Processing, "What was recorded" and the compact phone bar.
  - The loader, offline and error screens; the claim's success and failure states.
- **Dark mode:** only sign-in at 390, which is unchanged from R5.
- **Motion:** code only. Real audio across parts, a headset pause, and a mobile browser's play policy (Minor 5) were not tested.
- **Other:** 200% zoom, and the quality of the Vietnamese (the new keys are `draft: true`).
