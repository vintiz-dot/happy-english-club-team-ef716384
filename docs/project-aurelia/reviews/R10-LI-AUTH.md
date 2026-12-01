# R10-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 10 (after corrective round C6 and the lead's checkpoint 9 fixes)

Reviewer: independent and read-only. I built none of this and wrote none of the earlier reviews. I read the code at HEAD `208b345d` (main) in the `aurelia-cont` worktree; the candidate is `ecd01f44`, deployed at https://3fd63c03.happy-class-mate.pages.dev. In scope:

- `caffbd79`: the merge of `aurelia/c6-li`. Its account is `status/C6-LI.md`; I checked each claim against the code and the R10 captures.
- The lead's changes: `e6aa6000` (the staff `<main>` is `min-w-0 flex-1 overflow-x-clip`; `src/lib/publicPaths.ts` and `useAuth.tsx`), `04fc0a96` (sign-in's critical path: `Auth.tsx`, `UnderlineTabs.tsx`, `AuthMark.tsx`, `scripts/vite/preload-sign-in.mjs`, `PERFORMANCE_REPORT.md` 6.2 and 6.3).
- Another session's work, named as theirs and not scored against Aurelia: the voice session's `539537d0` ("teach the laptop" reworded).

**Motion was judged from the code, not seen.** Under the read-only brief I ran no suite, type-check, build or preview. The one thing I fetched was the deployed candidate's HTML and response headers (one `curl`, no sign-in), to check the new inline script against the site's Content-Security-Policy.

### What the captures show and do not show

I hashed every R10 capture (all 13 differ) and looked at each one I rely on.

- **The phone approval bar is seen pinned, mid-draft, for the first time:** `phone-bar-390.png` (bar y=745-844, "Objectives (2-4)" at the top), `phone-bar-768.png` (bar y=800-900, sidebar shown), `phone-bar-problems-390.png` and `phone-bar-refused-390.png`. The 768 forms of problems and refused, listed in `C6-LI.md`, were not captured.
- **The rebuilt-since-approval strip is seen** (`report-rebuilt-1280.png` y=503-618), and so are three Processing states (saved and stopped with "Where the audio goes" in view, and the admin's retry).
- **Two promised states are still not on screen, for the third round:**
  - `report-refused-approve-1280.png` shows the quiz editor. "Approve and share" is the last line, at y=864; the error and its Details are below the fold. `c6li.ts` promised it at the top.
  - `record-jump-1280.png` shows "What was recorded" collapsed behind "Show", then about 640 px of empty paper. The sidebar is cut at y=361 with bare grey under it. `c6li.ts` promised "transcript on the page, no blank paper".
  - Both come from the capture method, not the product. The "lift" (a negative top margin on `#root`) can move the page past the document's end, which no real scroll can do, and it drags the sticky sidebar with it (also 18 px in `processing-stopped-privacy-1280.png`, where "Happy" sits at y=5). So the Approve section after a refusal and the transcript box's capture-shift fix (C5) are still **judged from code**.
- **Sign-in** is captured at 390 and 1280 and looks like R7's `auth-390.png` / `auth-1280.png`: the animation-library removal changed nothing visible. The mascot arrives on the 1280 capture, so the lazy load works there.
- **Not recaptured in R10:**
  - the first phone screen of the Report region (where the strip's "Go to Approve" and the pinned bar would meet);
  - the approved, refused, problems and lesson-failed strips at 1280;
  - the lesson reports list and the pilot reader;
  - Voices;
  - the reset page, claim, the feedback form and the loader / offline / error screens;
  - any dark mode.
  For those, R9's (and R8's) captures and judgments stand, and C6's changes are judged from code.

## 1. Verdict

- Lesson workspace (`/teacher/lesson-report/:id`): **83.4/100 - NEEDS REFINEMENT** (R9 81.8, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **87.4/100 - NEEDS REFINEMENT** (R9 86.4, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **89.4/100 - NEEDS REFINEMENT** (R9 86.4, bar 95)
- Sign-in, reset, claim (and the bare address): **86.6/100 - NEEDS REFINEMENT** (R9 87.6, bar 92)
- System screens and the public feedback form: **90.4/100 - NEEDS REFINEMENT** (R9 88.4, bar 92)

C6 and the lead fixed most of R9, and this time much of it is seen:

- **R9 Major 1 is fixed, seen.** The root was the shell's `<main>`: it is now `overflow-x-clip`, not a scroll container (`Layout.tsx:671-675`). The bar pins at the bottom with the draft scrolled to Objectives, at 390 and at 768. The classroom-tools tab rises above it (y=673-728 at 390, y=730-785 at 768).
- **R9 Major 2 is fixed by its owner, the voice session** (`539537d0`): "Your answers also teach the voice engine each child's voice" (`lessonMonitorVoices.ts:35`). It no longer claims the answers are the only teacher. Not captured.
- **R9 Minors 1, 3, 6 are fixed, seen:**
  - "Rebuilt since it was approved: approve again to share it", with "Families see the report approved on 1 Dec 2026, 21:00, not this draft." (`report-rebuilt-1280.png`);
  - the problems state in warn, not red (`phone-bar-problems-390.png`);
  - the steps named as nouns ("Transcription", "Approval for families"), and "Now:" followed by the step's own words (`processing-retry-1280.png` y=506).
- **R9 Minors 2, 4, 5, 7, 9, 10, 11 are fixed or mostly fixed in code.** Minor 8 (the reset page's arrow) is not touched.

What keeps every score under its bar:

1. **A new Major, on sign-in's performance fix.** The sign-in preload is an inline script that the site's own Content-Security-Policy does not allow. It is written into the HTML of every address, not only sign-in. On the deployed candidate its hash is missing from the policy. In report-only mode, every app load now posts a violation to `/csp-report` and buries the evidence F-23 collects. The day the policy is enforced (documented as a one-line change), the preload is blocked silently.
2. **A new Major, on the flagship's phone form.** Now that the bar pins, an already-approved report keeps a filled "Approve again" at the bottom of every screen. Pressing it replaces the version families see, with the teacher's earlier edits, by the AI's unedited draft. The page itself says it holds the AI's draft. Neither the bar nor the dialog says the edits will be lost.
3. **Smaller residue:**
   - on a tablet, each objective is cut to about 14 characters and its two columns start at different heights;
   - the phone bar after a refusal says only "Not approved yet", and "2 to fix: Accept or delete 1 name suggestion" counts two ways;
   - "In progress" for an attempt that failed and is waiting for the next run;
   - a stopped recording's consequences are still in warn, and the Microphones notice talks about access to a report that is never made;
   - "Open report" in the pilot list does not open the page titled "Lesson report";
   - two public-path lists with the same names disagree, and the OAuth consent page's sign-in request is still lost;
   - three disclosure builds;
   - the motion contract no longer describes the tab line;
   - carried items: the paper mark, the round mark, press compression, the playhead, the Lark card.

Sign-in drops 1 point: Navigation rises with R9 Minor 11, and Functional completeness falls with Major 1. The system screens rise 2 with Minor 11, and the feedback form is where it mattered.

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:**<br>- "Staff only" sits one way, at the right of its heading: "Built from" at 1280 (`report-rebuilt-1280.png` x=1068-1167, y=652-680) and at 390 (`phone-bar-refused-390.png` y=154-184).<br>- The bar is a full-bleed hairline row in the page's own paper, with one filled button.<br>**Against:**<br>- At 768 the objectives read "Name six sea a" and "Gọi tên sáu cc", and the Vietnamese label wraps, so its box starts 19 px lower than its neighbour's (`phone-bar-768.png` y=226-302; new Minor 1).<br>- The heading "Go to Approve" lands on draws the browser's default ring, tight against the glyphs (`go-to-approve-390.png` x=96-423, y=121-148), not the kit's `FOCUS` ring with its offset. |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:**<br>- "Not approved" is said once (the sub-line is now "No family sees any of it until you approve.", `phone-bar-refused-390.png` y=95).<br>- The lesson failure is said once (`TeacherLessonReportReview.tsx:867-869`).<br>- "Now:" reads the step's own words.<br>**Against:**<br>- The refused bar has no reason and no way to it, and "2 to fix: … 1 …" counts two ways (new Minor 2).<br>- "In progress" on a failed attempt (new Minor 3).<br>- From code: once the bar pins on the first phone screen, "Ready to approve" is said twice (strip title and bar), with Approve offered two ways (new Minor 8). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:**<br>- The strip, its title row and the bar's status are `transition-none [&_*]:transition-none` (`ReportReadiness.tsx:91, 103-105, 140`), so a state that changes meaning changes at once.<br>- `goToSection` is smooth only at "full" (`:37`, `TeacherLessonReportReview.tsx:391`).<br>**Against:**<br>- The root, the shell-wide `* { transition: colors 200ms }`, is keyed to the OS only (`index.css:793-806`), not to the app's "off".<br>- Press compression is still `motion-safe:active:scale-[0.98]` (`button.tsx:50`).<br>- VoiceGroups' saving mark is still a `Loader2` frozen from outside (`VoiceGroups.tsx:157`, another session's file). |
| Functional completeness | 15 | 4 | 12.0 | **Good:**<br>- The rebuilt state (`reportReadiness` with `draftAt` / `approvedHere`, `lessonWorkspace.ts:1542-1562`), with its code-review case: an approval made on this page from a rebuilt draft is "approved".<br>- `runFailedWords` replaces the raw run code (`:186-196`), seen.<br>- The stopped state (`:250`, `:293-301`).<br>- R9 Major 2, by its owner.<br>**Against:**<br>- The pinned "Approve again" on an approved report sends the AI's draft over the teacher's approved edits (new Major 2).<br>- A stopped recording's consequences are in warn, and its Microphones notice talks about access (new Minor 4). |
| Navigation and discoverability | 10 | 5 | 10.0 | "See why" reaches the refusal's details (`TeacherLessonReportReview.tsx:401-405`). "Show me the first" and "Go to Approve" land focus where the eye goes (`ReportReadiness.tsx:33-42`). Back is unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | **Good:** R9 Major 1 is fixed and seen at 390 and 768; the tools tab clears the bar; the bar respects `env(safe-area-inset-bottom)`.<br>**Against:**<br>- The tablet objectives (new Minor 1).<br>- The first phone screen with the bar is not captured.<br>- A real iPhone (Safari, the bar inside a `fieldset`) is not measured: the lead's figure and the captures are Chromium. |
| Accessibility | 7 | 5 | 7.0 | **Good:**<br>- "Go to Approve" moves focus to the section heading (`tabindex -1`, `preventScroll`, `scroll-mt-24` clears the phone header, `TeacherLessonReportReview.tsx:121`).<br>- The bar's status is `aria-live="polite"`; the strip is deliberately not a live region, so a change is not said twice.<br>- The state is never colour alone.<br>**Minor:** the landing heading's ring is the browser default (craft, above). |
| Performance | 5 | 4 | 4.0 | Unchanged: the playhead at the top of the workspace; a `structuredClone` of the draft per keystroke (`:269`). |
| Design consistency | 5 | 4 | 4.0 | **Against:**<br>- Three builds of "one thing a press away" now: `ServerDetails`, admin's `VoiceDisclosure` (a copy) and the pilot's inline disclosure (new Minor 7).<br>- VoiceGroups is still restyled from outside (`voiceGroupsFrame.ts`). |
| **Total** | | | **83.4** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | R9 Minor 9 is fixed in code: "Open report ›" ends each row's button (`TeacherLessonReports.tsx:159-180`). Each row now carries two brass "open" actions side by side. Not captured. |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged and strong. "took you 6 min to read" says what the figure is (`:167`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | The disclosure chevron follows the level. VoiceGroups' frozen spinner (another session's). |
| Functional completeness | 15 | 5 | 15.0 | R9 Major 2 is fixed by its owner: the voice groups' intro no longer says "the laptop", nor that answers are the only teacher. The three privacy sentences are unchanged and right. |
| Navigation and discoverability | 10 | 4 | 8.0 | "Open report" opens the monitor's report here. The page whose title is "Lesson report" is reached by "Open lesson workspace →" (new Minor 5). |
| Responsive behaviour | 8 | 4 | 6.4 | Not captured at 390 in R9 or R10. |
| Accessibility | 7 | 5 | 7.0 | Unchanged: each link is named with its lesson; 44 px targets. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 4 | 4.0 | The hand-made disclosure (`:129-140`) beside `ServerDetails` (`:479-574`). |
| **Total** | | | **87.4** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good (code):** "What these figures are" now sits with the region links (`VoiceObservatory.tsx:137-140`), not alone in a band.<br>**Against:** Refresh's alignment is left to `PageHeader`, so R9's "mid-header" remains. Not captured. |
| Information hierarchy and usability | 15 | 5 | 15.0 | The age is now said twice: the header's badge and the facts line. The verdict carries none (`ReliabilitySection.tsx:46-54`). From code. |
| Animation and interaction (code) | 15 | 4 | 12.0 | `VoiceDisclosure` uses the kit's `Disclosure`; its chevron turns only above "off" (`voiceKit.tsx:110-128`). Nothing else changed. |
| Functional completeness | 15 | 5 | 15.0 | `readFailureDetail` (`voiceAdmin.ts:555-562`): a fetch that never left the browser is not blamed on the database, another TypeError is the page's, and the rest is what the database said. Cases are in the suite (I did not run it). |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | Not captured at 390. |
| Accessibility | 7 | 5 | 7.0 | Unchanged; the disclosure has `aria-expanded` / `aria-controls` and a 44 px target. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 4 | 4.0 | Admin no longer imports a lesson workspace part. `VoiceDisclosure` is a line-for-line copy of `ServerDetails`, though: a feature-level duplicate of what belongs in the kit (new Minor 7; C6-LI says so itself). |
| **Total** | | | **89.4** | |

### Sign-in, reset, claim and the bare address (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:** sign-in is unchanged and calm at both widths (`signin-390.png`, `signin-1280.png`).<br>**Against:**<br>- The pale 60 KB mark (`signin-390.png` x=82-125, y=25-63; `signin-1280.png` x=65-115, y=65-110).<br>- The reset page's arrow still hangs between two lines (R9 Minor 8; `ResetPassword.tsx:248-251` unchanged). |
| Information hierarchy and usability | 15 | 5 | 15.0 | One heading, the tabs, two fields, one filled button. The access card is the way on for a family without email. |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:**<br>- The form fade is Web Animations, opacity only, the `tab` duration, never on first paint or at "off" (`Auth.tsx:273-284`; "off" covers the OS request, `fx/motion.ts:78-81`).<br>- The underline is a FLIP inside the same budget (`UnderlineTabs.tsx:57-80`).<br>**Against:**<br>- The FLIP's start is measured only when the active tab changes, so a tab that changed width after mount (a web font arriving on sign-in) glides from a stale place.<br>- `MOTION_SYSTEM.md` §5 and §6 still describe framer-motion's `snappy` as the only engine (new Minor 6).<br>- Press compression is keyed to the OS. |
| Functional completeness | 15 | 4 | 12.0 | **Good:** `isPublicPath` + `replace` (`useAuth.tsx:60`).<br>**Against:**<br>- The preload script breaks the site's CSP on every page (new Major 1).<br>- A cold, signed-out load of the OAuth consent page still loses its request (new Minor 6b). |
| Navigation and discoverability | 10 | 5 | 10.0 | R9 Minor 11 is fixed: a sign-out on a public page leaves the person there, and anywhere else replaces the entry, so Back does not loop (`publicPaths.ts`, suite `public-paths`). |
| Responsive behaviour | 8 | 5 | 8.0 | Seen at 390. The phone downloads no mascot and no animation library (`AuthMark.tsx:27-34`). |
| Accessibility | 7 | 4 | 5.6 | Unchanged. |
| Performance | 5 | 4 | 4.0 | **Good:** 866 → 753 kB compressed before sign-in can run, and no layout shift (`PERFORMANCE_REPORT.md` 6.3, an honest table: run 2 shows sign-in no better).<br>**Against:**<br>- The gates are still missed (LCP 4.7-5.8 s on that profile against 2.5 s).<br>- The entry grew 626 → 657 kB raw (other sessions' providers).<br>- The suite's framer-motion guard reads only three files' direct imports (`preload-sign-in.test.mjs:78-81`), not the graph. |
| Design consistency | 5 | 4 | 4.0 | The shell's round `/favicon.jpg` (`Layout.tsx:265`). |
| **Total** | | | **86.6** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | The pale mark. Not recaptured. |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged. The loader, offline and error screens are still not captured. |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10.0 | R9 Minor 11 is fixed: a visitor's half-typed feedback survives a sign-out in another tab (`/feedback` is in `PUBLIC_PATHS`). |
| Responsive behaviour | 8 | 4 | 6.4 | The loader, offline and error screens are unseen at 390. |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | The 60 KB mark. The feedback form is not on the preload. |
| Design consistency | 5 | 5 | 5.0 | Unchanged. |
| **Total** | | | **90.4** | |

## 3. R9 findings: status

| R9 finding | State in R10 | Evidence |
|---|---|---|
| Major 1: the phone approval bar never pinned | **Fixed, seen** | `Layout.tsx:671-675` (`min-w-0 flex-1 overflow-x-clip`); `phone-bar-390.png` y=745-844 with Objectives at the top; `phone-bar-768.png` y=800-900; problems and refused at 390. Not seen: the first phone screen; the 768 problems and refused forms; Safari. Every `sticky` inside a staff page is now live (see §7). |
| Major 2: "teach the laptop" (another session's file) | **Fixed by its owner** | `539537d0`; `lessonMonitorVoices.ts:35`, `VoiceGroups.tsx:17`. The file header still says "The overnight job" (`:4`); a comment only. Not captured. |
| Minor 1: green "Approved" over a rebuilt draft | **Fixed, seen; residue** | `report-rebuilt-1280.png` y=520-600. Residue: the header still draws a green "Approved 1 Dec 2026, 21:00" chip (y=360-386) directly above "Rebuilt since it was approved" (`TeacherLessonReportReview.tsx:873-875`). The reopened report's own risk is new Major 2. |
| Minor 2: "Not approved" three times; the lesson failure twice | **Fixed in code; partly seen** | Sub-line `lessonWorkspace.ts:1546` (seen, `phone-bar-refused-390.png` y=95); header description `TeacherLessonReportReview.tsx:867-869`; strip words `:1577`, `ArrowUp` mark (`ReportReadiness.tsx:72`). The lesson-failed capture was not retaken. |
| Minor 3: a red box for an ordinary draft | **Fixed, seen at 390** | `phone-bar-problems-390.png` y=798 ("2 to fix" in warn); `lessonWorkspace.ts:1569`; the Approve section's list in warn (`TeacherLessonReportReview.tsx:781-785`). The 1280 strip was not retaken. |
| Minor 4: strip colours that did not settle | **Fixed in code; consistent where seen** | `ReportReadiness.tsx:91, 103-105, 140`. The rebuilt strip (neutral) and the three phone bars match their code. The approved and refused strips were not retaken. The root (`index.css:793-797`, keyed to the OS only) remains for every other status chip. |
| Minor 5: a stopped recording drawn as failed; a raw run code | **Mostly fixed** | A `stopped` state with `CircleStop` in quiet ink (`ProcessingLifecycle.tsx:45`); "A stopped recording is not transcribed." (seen, `processing-stopped-privacy-1280.png` y=192); "the last attempt did not finish: it took too long." (seen, `processing-retry-1280.png` y=506). Residue (new Minor 4): the consequence steps stay warn "Will not happen" with a Ban mark (y=158-167). `recordedLessonState.ts:164` still prints `run.reason` raw (the recorder's file). |
| Minor 6: "Now: Transcribed." | **Fixed, seen** | `STEP_TITLE` and `nowWords` (`lessonWorkspace.ts:162-180`); `processing-saved-privacy-1280.png` step names. Residue: "In progress" on the retry (new Minor 3). |
| Minor 7: the refusal's reason far from the strip; the dialog contradicting itself | **Fixed in code; not seen** | "See why" (`TeacherLessonReportReview.tsx:401-405`); dialog `actionLabel` "Try again" (`:940`). `report-refused-approve-1280.png` does not show the section. The phone bar has no way to the reason (new Minor 2). |
| Minor 8: the access card's arrow | **Not fixed** | `ResetPassword.tsx:248-251` unchanged since R9. |
| Minor 9: the pilot row's affordance; "you noted 6 min" | **Fixed in code; new naming problem** | `TeacherLessonReports.tsx:159-180`; new Minor 5. Not captured. |
| Minor 10: Voices' age three times; the network error blamed on the database | **Fixed in code** | `ReliabilitySection.tsx:46-54`; `voiceAdmin.ts:555-562`; `VoiceObservatory.tsx:119-121, 137-140`. Not captured. Refresh's alignment is declined ("the PageHeader primitive's"). |
| Minor 11: the sign-out redirect on public pages | **Fixed in code; residue** | `useAuth.tsx:60`, `publicPaths.ts`. Residue: a second list in `StartupGuard.tsx:20-24` disagrees (new Minor 6b). |
| R9 capture gap: the Approve section after a refusal; the Recording jump | **Still not seen (third round)** | `report-refused-approve-1280.png` (Approve at y=864); `record-jump-1280.png` (collapsed region, empty paper, the sidebar cut at y=361). |
| R5 Minor 8: the playhead | **Not fixed** | - |
| R5 Minor 9: the shell strip clipped | **Not seen in R10** | `SectionTabs.tsx:79-81` draws the fade (faint in R9's `c5li-report-390.png` x=430-442). Every R10 phone capture is lifted past the strip. |
| R5 Minor 13: the paper mark | **Not fixed, seen** | `signin-390.png` x=82-125, y=25-63. |
| R5 Minor 14: the shell's round mark | **Not fixed, seen** | `Layout.tsx:265`; every 1280 capture, top-left. |
| Press compression keyed to the OS | **Not fixed** | `button.tsx:50`. |
| R7 Minor 7: the Lark card (another session's) | **Not fixed, seen** | `processing-saved-privacy-1280.png` y=760-862 ("clock drift 11 ppm, offset 2.4 s, 39 of 42 moments agreed"). |
| Process: `PERFORMANCE_REPORT.md` lacked checkpoint 8's numbers | **Fixed** | §6.2 and §6.3, with method and the runs that disagree. |

## 4. New findings, most severe first

No Blocker.

### [Major] 1. Sign-in's preload is an inline script the site's own Content-Security-Policy does not allow, written into every page

Evidence:

- **The plugin** writes `<script data-hec-preload="sign-in">…</script>` into `index.html` (`scripts/vite/preload-sign-in.mjs:54-72`).
  - `index.html` is what Cloudflare serves for EVERY address of the app, so the script is inline on every page load. It returns early on every address but `/auth` and a signed-out `/`, but it has already run by then.
  - Its text embeds the build's hashed chunk names (`:41-52`), so its hash changes with every build.
- **The policy** (`public/_headers:14`) is `script-src 'self' 'sha256-MgfrBZ…' 'sha256-e7hT…' 'unsafe-hashes' 'sha256-pwQd…' blob:`. Its header comment says the first two hashes are the theme-boot script (LF and CRLF) and the third is one inline handler. There is no `'unsafe-inline'` and no nonce.
- **The deployed candidate** (`GET https://3fd63c03.happy-class-mate.pages.dev/teacher/dashboard`, signed out):
  - the response carries `content-security-policy-report-only` with exactly those hashes;
  - I hashed both inline scripts in the HTML. Theme boot, 610 characters: `MgfrBZQae7SnUdEzeisUq2vYwditKlX4jqhkpiO0hAM=`, **in the policy**. `data-hec-preload="sign-in"`, 1,031 characters: `gs03kWvLmVUUl/CziN380Q3n1FE2A761n88L/lATg9k=`, **not in the policy**.
- **`_headers:4-5`:** "To enforce, rename the header … (one line; nothing else changes)". `functions/csp-report.js` logs every report and, with the KV binding, counts it per day, directive and screen.
- **No test notices.** The header comment names `scripts/pgtest/csp-headers.test.mjs` as the check on inline scripts; that file is not in this tree. `preload-sign-in.test.mjs:73` checks that the tag is in the HTML, not that the policy allows it.
- **The measurements in `PERFORMANCE_REPORT.md` 6.3** were taken on a local `vite preview`, which does not serve `_headers`. So they could not see this.

Why it matters:

- **Today, in report-only mode**, every page load of every user posts a `script-src` violation to `/csp-report`. The F-23 rollout reads those reports to decide whether the policy can be enforced. One violation on every screen, every visit, buries the real ones, or teaches whoever reads them to ignore `script-src`.
- **On the day the owner makes the documented one-line switch**, browsers block the script. Sign-in silently loses the A41 gain, and nothing fails: the page still works, only slower, and no test is red.
- The person signing in never sees any of this. That is exactly why it will not be noticed.

Fix (either is fine; the first keeps the timing):

- **Hash at build time:** in the plugin's `closeBundle` (or `generateBundle`), compute `sha256` of the exact script text it inserted, and add `'sha256-…'` to the `script-src` of the built `dist/_headers` (Cloudflare Pages reads `_headers` from the output folder). Then add a suite case that builds a fixture `index.html` and asserts every inline `<script>` in it has its hash in the policy line, LF and CRLF, as the theme boot does.
- **Or no inline script:** emit the logic as a static file (for example `/preload-sign-in.js`, cache-busted by its own content hash, `<script src>` in the head), which `'self'` already allows. Measure again on the deployed site, since this costs one request.
- In either case, say in `_headers` that the preload is the third inline script. Restore or re-point the CSP suite the comment names.

Files: `scripts/vite/preload-sign-in.mjs`, `public/_headers`, `scripts/pgtest/preload-sign-in.test.mjs`.

### [Major] 2. On a phone, an approved report pins a filled "Approve again" to every screen, and pressing it replaces the teacher's approved edits with the AI's unedited draft

Evidence (from code; no R10 capture of the approved state at 390):

- **A reopened report loads the AI's draft, never the approved version.**
  - `LessonReportEditor` loads `row.body` from `lesson_report_drafts` (`TeacherLessonReportReview.tsx:238-250`).
  - `approve_lesson_report` does not write the teacher's version back. R9 Minor 1 and C6 recorded this as "needs backend".
  - C6's own approved sub-line says it: "This page shows the AI's draft; families see the approved version, edits included." (`lessonWorkspace.ts:1555`).
- **Now that the bar pins, it offers Approve in that state, on every screen.**
  - `ApprovalBar` renders the page's `ApproveButton` for every state but `fix` and `list_failed` (`ReportReadiness.tsx:152-159`). For `approved` that is a filled "Approve again" (`TeacherLessonReportReview.tsx:842-845`; `ApproveButton` default variant, `ReportReadiness.tsx:61-64`).
  - Its status line reads "Approved 1 Dec 2026, 21:00" in leaf.
  - On a desktop the strip deliberately offers nothing for `approved` (`readinessAction` is null, `:399-418`), so the two widths disagree on whether an approved report has a next action.
- **The confirmation does not say what is lost.**
  - The dialog reads "Approve this report again?" and "This replaces the report families see now." (`lessonWorkspace.ts:1482`).
  - The Approve section's note says "Approving again replaces what families see now with this version." (`TeacherLessonReportReview.tsx:770-772`).
  - Neither says that "this version" lacks the corrections the teacher made when they approved it.
  - The name suggestions are re-asked (they are problems), but text corrections, comments and the class-focus wording are not. Those are what the teacher fixed in the AI's text.

Why it matters:

- The rule of the house is that nothing reaches a family before a teacher has approved it, and the point is that the teacher has corrected it.
- A teacher who reopens a report on their phone to look at it sees a primary button at the bottom of every screen. One tap and a confirmation, which reads as routine, replace the corrected report with the raw AI draft, mistakes included.
- This was latent while the bar never pinned (Approve sat after the whole draft). Fixing R9 Major 1 made it a constant invitation.

Fix:

- **In `ApprovalBar`:** for `approved` show the status only, with no button, as the desktop strip does. Keep Approve for `ready`, `changed` (rebuilt or edited) and `refused`.
- **In the approve dialog,** when `approved.data && !approvedHere && !touched && !rebuilt`, add a first line: "This page shows the AI's draft from <date>, not the version you approved on <date>. The changes you made then are not in it and will be replaced." Name the dialog's primary "Replace with this draft".
- Keep "needs backend" in the ledger: load the approved version back into the editor (`lesson_reports`), after which this warning can go.
- Add both cases to `lesson-workspace.test.mjs`: no button in the bar for `approved`; the dialog's line in that state only.

Files: `ReportReadiness.tsx`, `TeacherLessonReportReview.tsx`, `lessonWorkspace.ts` (`approvalSummary`).

### [Minor] 1. On a tablet, each objective is cut to about 14 characters and its two columns start at different heights

Evidence:

- `phone-bar-768.png` y=226-302 and y=385-462: "Name six sea a", "Gọi tên sáu cc", "Use can / can'", "Dùng can / ca".
- "Objective in Vietnamese" wraps to two lines, so its box starts at y=262 against y=281 for its neighbour.
- The cause: the row is `flex flex-wrap` with the fields' grid at `basis-64` and `sm:grid-cols-2`, beside a 128 px "Met" select and the delete button (`TeacherLessonReportReview.tsx:483-497`). With the 224 px sidebar at 768, each field gets about 148 px.

Why it matters: the objectives are what the teacher checks before approving. On an iPad, the common classroom device, each one must be opened to be read.

Fix:

- Below `lg`, give the two fields the whole row (`basis-full lg:basis-64`), with Met and delete on the row under them.
- Or make the objective a two-row `Textarea`, as "What was taught" already is.
- Keep the labels to one line.
- Recapture at 768.

### [Minor] 2. The phone bar after a refusal says only "Not approved yet", and "2 to fix" counts two ways

Evidence:

- `phone-bar-refused-390.png` y=769-831: "Not approved yet" with a filled "Try again". These are the never-tried words (`lessonWorkspace.ts:1590`, `short: "Not approved yet"`), and the bar has no way to the reason (`ReportReadiness.tsx:147-149`). "See why" lives on the strip, scrolled away.
- `phone-bar-problems-390.png` y=798-822: "2 to fix: Accept or delete 1 name suggestion." The count and the first problem's own count collide (`ReportReadiness.tsx:141-145`).

Fix:

- Refused `short`: "Refused: see why", with the bar's status as a `QuietAction` to `goToSection(APPROVE_SECTION_ID)`, beside Try again.
- Fix: "2 to fix · first: accept or delete 1 name suggestion".

### [Minor] 3. "In progress" for an attempt that failed and waits for the next run

Evidence:

- `processing-retry-1280.png`: the header chip "Transcription: in progress" (y=312); the step "In progress" with an hourglass (y=780); "The last attempt did not finish: it took too long."; and a second hourglass, "No progress figure is recorded for this step." (y=830).
- The retry is the `current` state (`lessonWorkspace.ts:340`), whose word is "In progress" (`:148`). Nothing is running.

Fix:

- A `waiting` state, or a `stateWord` override for the retry: "Will try again". The chip then reads "Transcription: will try again", with no "No progress figure" line on it.
- Consider the same for the queued step ("Waiting").

### [Minor] 4. A stopped recording: its consequences stay in warn, and the Microphones notice talks about access to a report that is never made

Evidence:

- `processing-stopped-privacy-1280.png`:
  - "Transcription — Will not happen" in warn with a Ban mark (y=158-167; `MARK.blocked`, `ProcessingLifecycle.tsx:46`). C6 made the record step and the lifecycle's tone neutral; the steps after it are still warn.
  - "Where the audio goes. No lesson monitor report is made for this lesson…" (y=421). Then, under Microphones: "No lesson monitor report you can open for this lesson. A report opens only for the lesson's own teacher, until 14 days after the lesson." with a lock (y=648-671).
- `MonitorNotice` decides from `reportReadable` alone (`speakerKinds.tsx:142-149`) and ignores the lifecycle's own knowledge that none will come (`audioPrivacyOf` → `noReportHere`, `lessonWorkspace.ts:609`).
- The fixture's `reportReadable` is not "yes". For the lesson's own teacher inside the window the notice would read "There is no lesson monitor report for this lesson." So this shows where the page cannot confirm the reader, and the page's code is at fault, not the data: it knows no report is coming.

Fix:

- Pass the lifecycle's `noReportHere` to `MonitorNotice`: "No lesson monitor report is made for this lesson: the recording was stopped." With a dashed circle, no lock.
- After a `stopped` record step, draw the blocked steps in quiet ink (`text-hec-ink-soft`). Keep warn for a refusal or a class that is switched off.

### [Minor] 5. "Open report" in the pilot list does not open the page called "Lesson report"

Evidence: each row's button now ends in brass "Open report ›" and opens the lesson monitor's report in place (`TeacherLessonReports.tsx:159-180`). The link beside it, also brass, "Open lesson workspace →" (`:181-186`), opens `/teacher/lesson-report/:id`, whose title is "Lesson report" (`TeacherLessonReportReview.tsx:866`). AGENTS.md calls it "ONE page" for the lesson and class report.

Why it matters: the teacher looking for "the lesson report" presses the one that says "report", and gets the other one.

Fix: "Read it here ›" for the row and "Open lesson report →" for the link, or "Open the monitor's report". Keep the sr-only lesson name on both.

### [Minor] 6. The motion contract no longer describes the tab line; two public-path lists disagree

(a) Motion (judged from code):

- `MOTION_SYSTEM.md:79` says the tab indicator "moves on `snappy`", and `:94` says "framer-motion 12 is the only motion library". Since `04fc0a96` the line is a Web Animations FLIP with `cubic-bezier(0.22, 1, 0.36, 1)` (`UnderlineTabs.tsx:56-80`), and Auth's fade is Web Animations too.
- The FLIP's start (`lastSpot`) is measured only when `active` changes. A tab whose width changed after mount (sign-in's tabs when the web font swaps in; the workspace's "Noticed 3" / "Who spoke 4" counts that arrive later) starts its glide from a stale place.
- Fix:
  - update §5 and §6 (Web Animations is allowed for these two, with the same durations and level rules);
  - in the layout effect, measure the previously active trigger's current box (Radix keeps every trigger mounted), not a remembered number.

(b) Public paths:

- `src/lib/publicPaths.ts:8` and `StartupGuard.tsx:20-24` both define `PUBLIC_PATHS` / `isPublicPath`:
  - `/` is public in the guard's and not in the new list;
  - `/.lovable/oauth/consent` is public in the new list and not in the guard's.
- So a signed-out person following an agent's connection link is still bounced to `/auth` by the guard, with no `next` (`StartupGuard.tsx:48-49`), before `OAuthConsent.tsx:30-32` can send them to `/auth?next=…`. After signing in they land on the dashboard, and the connection never completes.
- R9 asked to reuse one list.
- Fix: the guard imports `isPublicPath` from `publicPaths.ts` and keeps `/` as its own named exception; `public-paths.test.mjs` asserts the guard uses it.

### [Minor] 7. Three builds of "one thing a press away"

Evidence:

- `ServerDetails` (`components/lessonWorkspace/ServerDetails.tsx:15-…`).
- Admin's `VoiceDisclosure`, a copy of it (`voiceKit.tsx:110-128`; C6-LI.md calls it so).
- The pilot's inline "Where the audio goes" (`TeacherLessonReports.tsx:129-140`).
- R9 counted two.

Fix: one `DetailsDisclosure` in `@/components/aurelia` (lead-only), used by all three, then delete the copies.

### [Minor] 8. With the bar pinned, the phone's first screen says "Ready to approve" twice and offers Approve two ways

Evidence (from code; the first phone screen is not captured):

- The strip's title is `readiness.title` and the bar's status is `readiness.short`, both "Ready to approve" (`lessonWorkspace.ts:1597`).
- The bar pins whenever the draft's fieldset has begun on screen. It starts under the strip at about y=681 in R9's `c5li-report-390.png`, so the bar sits at y≈744-844 on the first screen.
- The strip also carries "Go to Approve" (`TeacherLessonReportReview.tsx:406-410`), added because the bar did not pin. For a failed class list the same link says "Go to Approve" while the action there is "Load the class list again" (`:411-417`).
- The heading it lands on draws the browser's default ring (`go-to-approve-390.png` x=96-423, y=121-148), not `FOCUS`.

Fix:

- Below `lg`, drop "Go to Approve" now that the bar pins; keep "See why".
- Or keep it, name it per state ("Load the class list again" for `list_failed`), and give the landing heading `FOCUS`-style `focus-visible` classes.
- Recapture the first phone screen.

### Process notes (not scored)

- **Captures:** the lift method (`c6li.ts:218-240`) can carry the page past the document's end and the sticky sidebar with it (`record-jump-1280.png`, `processing-stopped-privacy-1280.png`). Two promised states are again not on screen. Clamp the lift to the document's real scroll range, or use a real `window.scrollTo` after the presses, and check each capture against its one-line promise before handing it over.
- **`data-audio-privacy`** (`ProcessingLifecycle.tsx:125`) is product markup whose only reader is the preview. That is harmless, but name it in the component's comment as a test hook (it is) so nobody removes or reuses it blindly.
- **For other reviewers (the shell change touches every staff page):** with `<main>` no longer a scroll container, every `sticky` inside a staff page is now live.
  - The kit's `DataTable` `Thead` (`DataTable.tsx:64`, `sticky top-0 z-10`) now sticks under the shell's top bar (z-40 / z-50 at `top-0`), so it is hidden there rather than useful. `TuitionStudentTable` already opts out (`:125-127`).
  - `AgendaView.tsx:231` and `PodiumBoard.tsx:697` change behaviour too.
  - Wide content that relied on `<main>` scrolling sideways is now clipped. I found none unwrapped in a quick look (`StudentAuditPanel.tsx:532-538` has its own scroller), but I did not look at every legacy screen.

## 5. What would raise each score to its bar

### Lesson workspace: 83.4 → 95

1. **Functional (4 → 5):** Major 2; Minor 4.
2. **Hierarchy (4 → 5):** Minors 2, 3 and 8.
3. **Responsive (4 → 5):**
   - Minor 1;
   - the first phone screen captured with the bar, and the problems and refused bars at 768;
   - one check on a real iPhone, since the bar sits in a `fieldset`.
4. **Craft (4 → 5):**
   - Minor 1;
   - the landing heading's ring (Minor 8);
   - the header's green "Approved" chip quiet while the strip says "Rebuilt";
   - dark captures of the Report region.
5. **Animation (4 → 5):**
   - the shell's `*` colour transition keyed to the app's level;
   - press compression on `useMotionLevel()`;
   - "Saving…" in words in VoiceGroups (its owner).
6. **Performance (4 → 5):** the playhead in a small store; edits without a whole-draft `structuredClone`.
7. **Consistency (4 → 5):** Minor 7; VoiceGroups changed by its owner, then `voiceGroupsFrame.ts` deleted.
8. **Seen at last:** the Approve section after a refusal, and the Recording jump's transcript box.

### Lesson reports list and pilot: 87.4 → 90

1. Minor 5.
2. Recapture the list and the pilot at 390 and 1280.
3. Minor 7 (one disclosure).

### Voices: 89.4 → 95

1. Capture at 390 and 1280, light and dark, including the failure detail.
2. Align Refresh with the title (a `PageHeader` option, lead-only).
3. Minor 7.

### Sign-in, reset, claim: 86.6 → 92

1. Major 1.
2. Minor 6 (the motion contract, the FLIP's start, one public-path list).
3. R9 Minor 8 (the reset arrow).
4. Performance: meet A41's gates (the prerendered sign-in A41 names), and guard the graph, not three files' imports.
5. The mark as an inline vector (needs the owner's logo), and the same mark in the shell.

### System screens and feedback: 90.4 → 92

1. The mark.
2. Capture the loader, offline and error screens at 390 and 1280, light and dark.

## 6. Genuinely good: keep it

- **The root fix for sticky.** One class in the shell, with the reason written beside it, instead of a `fixed` workaround per page. It also makes Split's side column and the highlights bar work.
- **`reportReadiness` grew instead of forking.** `draftAt` and `approvedHere` add the rebuilt case and its code-review edge (approved here from a rebuilt draft), still one pure decision for strip and bar.
- **`runFailedWords` and the `stopped` state.** Codes become words, and unknown reads "did not finish". A deliberate stop is no longer a red failure.
- **Steps named as nouns, "Now:" with the step's own words.** The chips now read true in every state they were wrong in.
- **`readFailureDetail`.** A precise, tested rule for whom to blame, with the browsers' own words.
- **The A41 work is honest.** `PERFORMANCE_REPORT.md` 6.3 shows the run where sign-in did not improve and claims no figure for it. The phone downloads neither the mascot nor the animation library, behind a box of his size, so nothing moves.
- **`publicPaths.ts` with `replace`.** The behaviour R8 and R9 asked for, held against the routes in `App.tsx` by a suite.

## 7. What I could not judge

- **The first phone screen of the Report region** (the strip and the pinned bar together), the 768 problems and refused bars, and any approved state at 390: not captured. Major 2 and Minor 8 are from code.
- **The Approve section after a refusal, and the Recording jump's transcript box:** the captures miss them (§ "What the captures show").
- **A real iPhone:** the bar's pin is seen in Chromium only.
- **The list, the pilot, Voices, reset, claim, feedback, the loader / offline / error screens:** not recaptured in R10.
- **Dark mode:** no R10 capture.
- **Motion:** from code only.
- **The CSP reports themselves:** I did not read `/csp-report`'s logs. The finding rests on the deployed headers and the hash I computed, not on observed reports.
- **Performance figures:** the report's. I measured nothing.
- **Suites, type-check and lint:** not run (read-only brief).
