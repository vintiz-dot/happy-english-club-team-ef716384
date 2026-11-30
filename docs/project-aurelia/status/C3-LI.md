Where I am / next step: every R6-LI-AUTH finding I own is written and committed on `aurelia/c3-li` (Major 1; Minors 2, 3, 4, 5, 7, 8, 10, 11; the rest of R5 Minors 8 and 9 where cheap; QA-ENGINEERING-3 Minor 4; R6-ADMIN N5). Code-reviewed (medium): its six findings are fixed but one, which is the dialog's (Needs the lead 1). The four permitted suites pass: `lesson-workspace.test.mjs` 562, `voice-admin.test.mjs` 148, `signup-form.test.mjs` 37, `lesson-report-navigation.test.mjs` 3. NOT run here: tsc, vite, eslint, bun, `run.mjs`, any preview. Next for the lead: type-check and lint the combined code, run `run.mjs`, then the recipe below (390 and 1280, light and dark, reduced motion).

# C3 LI: the Report region, the reset page, the record, the player, Voices (corrective round 3)

Branch `aurelia/c3-li` from `9a75093c` (origin/main). Presentation and flow only. No query, rpc, table write, edge-function call, auth call, role check, route or storage key was added or changed. The report's build and approve calls keep their arguments. An approval still needs the teacher's explicit confirmation: a named dialog that stays open until the server answers. Speaking seconds stay staff-only. No voice guess is shown as a name.

## What changed, per finding (one line each)

- **R6 Major 1 (Report region):** `TeacherLessonReportReview.tsx` is rebuilt on the system:
  - Aurelia `Section` hairlines (no `card`, no card in a card), hairline rows for items, a visible label above every field, StatusBadge states.
  - "Each child" shows Absent in red with its word (danger + icon); a left-out child says "Left out: this family gets no part."
  - `hec-warn` replaces `text-amber-700`; times are tabular `mmss` with no `font-mono`; the approval and due dates are readable (`hanoiDateTime`, `lessonDay`).
  - Build again and Approve are named `ConfirmDestructiveDialog`s. The approve dialog lists what goes out, from `buildApproval`'s own counts (`approvalSummary`).
  - A refusal is said in house words; the server's message sits behind "Details" (`ServerDetails`, new); Try again is offered.
  - Loading is shaped skeletons; building is said in words (no spinner).
  - "Draft written by the AI" with its approval state above the draft.
  - On a phone, a sticky bar shows the count, the first problem and "Show me", which jumps to the field.
  - Build and Download stand only on the Report region.
  - `LessonPhotoCapture` and `LessonPlanPicker` (the region's parts) get the same treatment: no spinner, a delete dialog, failures in words, 44 px controls.
- **R6 Minor 2 (reset at 390):** one line names the account ("For <e-mail>" + VI). "Not your account?" is a toggle, offered only when the session is not the link's own or the account changed. The submit is in the first screen.
- **QA-ENGINEERING-3 Minor 4:** every auth event's session names the account (`resetAccount.ts`, pure). A different person, or none, while the form is open clears the typed passwords and is said. The notice is measured against the person the form opened for, and goes when they are back. Nothing is sent while signed out.
- **R6 Minor 3:** the record's alert names only reads it shows: the plan is dropped, and the approved report and draft are said as "the report's notes on each child" (`RECORD_UNSHOWN_SOURCES`).
- **R6 Minor 4:** the office's source line says "none", never "no". The lesson monitor reads "only the lesson's teacher can open it".
- **R6 Minor 5:** a `NotAllowedError` from `play()` is "The browser held the sound back. Press Play again.", in ink.
  - The part stays loaded, and a voice's span end is kept.
  - AbortError says nothing; "deleted" wording is only for real failures (`playRejection`).
  - The same applies to the pilot player, which now plays a loaded part inside the tap.
- **R6 Minor 7:** Voices prints no command line ("The lesson monitor publishes them after each run. If none arrives, tell the developer."), in the stale/missing path and in Enrolment.
- **R6 Minor 8 (feedback):** "I am a..." starts empty. Send asks in place (EN/VI) and sends nothing, because the column has no "not said" value. The choice is a native radio group, and focus moves to the thank-you.
- **R6 Minors 10, 11:** the lesson list has the same width and left edge as the workspace and the monitor. Its search example comes from the person's own latest lesson.
- **R5 Minor 8 (rest, cheap part):** `play` no longer changes every frame (head read from a ref). VoiceGroups is mounted as a memo with one stable play callback.
- **R5 Minor 9 (rest):** the workspace tabs sit on a sunken track, unlike the shell's open strip. Rebuild is no longer above Play on other regions.
- **R6-ADMIN N5 (owner, 30 Nov):** `DataReveal` is removed from the Models, Reliability and Verification charts. The bars and lines still animate in place through the kit.
- **Motion:** the transcript legend's chevron honours the app's Off.

## Lines near a report write or an auth call (behaviour unchanged)

- **`TeacherLessonReportReview.tsx`, `runBuild`:**
  - `const redo = !!approved.data; ... await buildDraft.mutateAsync(redo);` is the same call and argument.
  - It now runs straight away when there is no draft, or from the dialog's confirm when there is one.
  - The success toast is shown after the call answers, as before.
- **`TeacherLessonReportReview.tsx`, `confirmApprove`:**
  - `const args = buildApproval(draft, review, { sessionId, enrolled: records.data.enrolled, workOwner: records.data.workOwner, lessonPhotoIds: (photos.data ?? []).map((p) => p.id), model: row?.model ?? null });` then `await approve.mutateAsync(args);` once, then the toast and `void download.run(sessionId)` as before.
  - The suite holds that text.
- **`TeacherLessonReportReview.tsx`, `window.confirm`:** both calls are gone (dialogs). The problems guard now jumps to the problem instead of toasting.
- **`LessonPhotoCapture.tsx`:** `add.mutateAsync({ files, kind, caption })` and `remove.mutateAsync(p)` are unchanged; the delete is asked in a dialog.
- **`LessonPlanPicker.tsx`:** the `mutationFn`s, `add.mutate(pick)` and `remove.mutate(p.id)` are unchanged. Only `onError` / `onSuccess` say the result on the page instead of in a toast.
- **`ResetPassword.tsx`:**
  - `supabase.auth.onAuthStateChange` (one), `supabase.auth.getSession()` (one) and `supabase.auth.updateUser({ password })` (one) are unchanged.
  - The callback passes every event's session to `take` (display only). `setReady(true)` on `PASSWORD_RECOVERY` and in getSession, and `setSessionChecked(true)`, are as before.
  - `canSubmit` is also false while no account is signed in.
  - There is no sign-out.
- **`ReceptionFeedback.tsx`:** the insert row is byte-identical. Send refuses in place before it when no relation is chosen.

## Preview: URLs, clicks, expected results

Base: `http://localhost:8091/?screen=<id>&...`. Phone frame: `/phone.html?w=390&h=844&q=<URL-ENCODED query>`; unencoded `&` goes to the frame.

### Report region (`c1li-lesson&view=report`, own teacher)

1. `&report=none`:
   - The page reads "No draft yet. Add photos ... press Build report."; the header's filled "Build report".
   - Press it: a toast "Building the draft...". No dialog appears (nothing to lose).
2. `&report=loading`: two shaped skeletons under "Lesson photos"; no spinner anywhere on the page.
3. `&report=loadfail`: "The lesson draft could not be loaded" with Try again.
4. `&report=building`:
   - A sunken line "Building the draft from the lesson's transcript...".
   - The header button reads "Building the draft…", disabled, with an hourglass and no spin.
5. `&report=failed`:
   - "The draft could not be built". "Details" opens "upstream model overloaded (529)...".
   - The retry reads "Build again".
6. `&report=problems` at 390:
   - The sticky bottom bar reads "2 to fix: Accept or delete 1 name suggestion." with "Show me".
   - "Show me" scrolls to Each child and focuses that suggestion's Accept.
   - At 1280, "Approve and share" lists both problems as links; the second jumps to the quiz's "Quiz title" (never the "Set it" tick).
   - The third child shows a red "Absent" badge with its icon and word, unticked: "Left out: this family gets no part."
   - "Name suggestions" shows a Staff only badge and "1 to decide".
7. `&report=ready`:
   - "Ready to approve..." is shown. Press "Approve and share with families" to open the dialog "Approve and share this report with families?".
   - The dialog lists: Each family sees...; Parts go out for N children; M left out (at least the Absent child); No photo is shared.; The review quiz (2 questions) is set as homework.
   - "Not yet" has focus. Confirm shows "Approving…", then the dialog closes and the toast appears.
8. `&report=ready&approve=refuse`:
   - Confirm, and the dialog STAYS open with "It did not work." and "The report was not approved, and nothing was sent to families...".
   - Press "Not yet": the page shows "The report was not approved" with Details (`new row violates row-level security policy for table "lesson_reports"`) and Try again (it reopens the dialog).
9. `&report=approved`:
   - The header badge reads "Approved <d Mon yyyy>, 21:00" (yesterday, Hanoi).
   - Above the draft: "Draft written by the AI" and "Families see the report approved on ...".
   - The button reads "Approve again". Rebuild opens "Build a new draft of an approved report?".
10. `&report=ready&build=refuse`:
    - Rebuild opens the dialog. "Build a new draft" leaves it open with "It did not work." and the house words.
    - Close it: "The draft could not be started" with Details ("This lesson already had 3 draft runs today...").
11. `&view=recording` (any report):
    - The header has no Build, Rebuild or Download.
    - The five tabs sit on a sunken track, distinct from the shell's open strip above.

### Record and player

12. `?screen=c1li-lesson&view=recording&viewer=admin&case=recordfail`, scrolled to "What was recorded":
    - The alert names "who's-speaking taps, the class list, attendance, points and saved transcripts", and no plan.
    - The source line reads "approved report: none; draft: yes; lesson monitor: only the lesson's teacher can open it; saved transcript: could not be read; who's-speaking taps: could not be read."
13. `&case=planfail&viewer=admin`:
    - On Recording, no alert in "What was recorded".
    - On `&view=report`, "What this lesson covered" reads "The course-book lessons could not be loaded" with Try again.
14. Held Play (needs the silent-WAV stub of C1-LI Needs the lead 2):
    - Run headless Chrome with `--autoplay-policy=document-user-activation-required` on `&view=recording`.
    - In devtools: `document.querySelector('button[aria-label="Play"]').click()` (an untrusted click is no user activation).
    - Expected: "The browser held the sound back. Press Play again." in ink (role=status), and the button shows Play.
    - A real click plays from the same moment with no second download.
    - Other player states, unchanged: `&case=deleted|noaudio|partsfail`.

### Sign-in and system

15. `?screen=auth-reset` at 390x844, after 0.6 s:
    - "For preview@example.invalid" + VI in one line under the heading; no "Not your account?".
    - "Update password" ends above y=844.
16. Phone frame, failed link:
    - `/phone.html?w=390&h=844&q=screen%3Dauth-reset%26recovery%3D0%26error%3Daccess_denied%26error_code%3Dotp_expired` shows "This reset link has expired or was already used" and "Request a new link", with no form.
    - Without `%26recovery%3D0`, after 0.6 s it adds "This device is signed in as preview@example.invalid ..." and "Go to my home page".
17. `?screen=feedback`:
    - Nothing is chosen under "I am a...". Type a message and Send: an alert reads "Please choose who you are: parent, student, visitor or other." with VI; the four choices are outlined red; nothing is sent.
    - Choose one: the alert clears. Send: the thank-you, with focus on it.
    - Tab reaches the group, and the arrow keys move the choice.

### Voices and lists

18. `?screen=c1li-voices&diag=stale` (and `&diag=missing`):
    - The line ends "The lesson monitor publishes them after each run. If none arrives, tell the developer."; no `voice_admin.py`; the Enrolment description has no command.
    - With `&diag=populated`, scrolling down shows the Reliability, Verification and Models charts already drawn (no reveal on scroll); bars and lines grow in place at motion "full".
19. `?screen=teacher-class-reports` at 1280:
    - The left edge equals the workspace's and the monitor's (`max-w-4xl`).
    - The search example is "e.g. <first word of the latest class> or <d Mon>".

## Needs the lead

1. `ConfirmDestructiveDialog` (not mine) draws Approve's confirm in the destructive red. It also shows the shared Button's spinner (motion-safe) while the promise runs, behind the busy label. For Approve, a `variant` prop (primary confirm, the same stays-open behaviour) would suit; until then Approve looks like a deletion (code review finding, left open).
2. Preview of QA-ENGINEERING-3 Minor 4: the fake auth sends no SIGNED_IN for another person. In `fakeSupabase.ts` `onAuthStateChange`, add `if (RECOVERY && param("switch") === "1") setTimeout(() => cb("SIGNED_IN", { ...session, user: { ...user, id: "user-other", email: "other@example.invalid" } }), 3000);`, and `"2"` for `cb("SIGNED_OUT", null)`.
   - Expected with `?screen=auth-reset&switch=1`: after 3 s the typed passwords clear and "The account on this device changed to other@example.invalid. The passwords you typed were cleared. Check before you save." appears.
   - Expected with `&switch=2`: "This device is no longer signed in...", and Update password stays disabled.
3. Type-check, eslint and `run.mjs` on the combined code. `node scripts/design-rollout-inventory.mjs` will see one new arbitrary variant: `[&:has(:focus-visible)]:outline*` on the feedback radios, the card showing its radio's keyboard focus.
4. Not done (not mine, or needs an asset or a profiler):
   - Paper mark (R5 Minor 13): `SchoolMark.tsx` was committed by the lead within the day; needs an asset.
   - Shell favicon (R5 Minor 14).
   - Assistant button padding (R6 Minor 9).
   - VoiceGroups 44 px, "Saving…" in words, and `flat` / `headingAs` (R6 Minor 12).
   - Playhead isolation (R5 Minor 8, rest).
   - SpeakerStrip triple statement (R5 Minor 7, rest).
   - Behaviour-level suites (R6 Minor 6).
   - `useSessionClassReport`'s `reportNote` uses `toLocaleDateString()`.
5. The silent-WAV stub in `fakeFiles.ts` (C1-LI Needs the lead 2) is still needed for item 14 and for playback across parts.

## Needs the owner

- **Feedback form:** a visitor who skips "I am a..." is now asked to choose. Two other options would change data: store `'other'`, or add a "not said" value (a migration).
- **Vietnamese drafts (`draft: true`):** the new reset sentences and the feedback form's choose-who-you-are line.
- **Carried:** the pilot page's privacy line ("school laptop", "30 days").

## Developer notes moved off the page (R6 Minor 7)

- **Publishing:** the figures come from `voice_admin.py publish` on the lesson monitor's machine; each processing run also does it.
- **Consent:** recorded with `voice_admin.py consent` / `consent-all`.
