# R12-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 12 (after corrective round C8 and the lead's R11 fixes)

Reviewer: independent and read-only. I built none of this and wrote none of the earlier reviews. I read the code at HEAD `95c7d245` (main) in the `aurelia-cont` worktree. The candidate is `20e68685`, deployed at https://85532396.happy-class-mate.pages.dev. In scope:

- **C8-LI**, merged as `83bd2854` (`aurelia/c8-li`, commits `8e404592` .. `022ef71c`). Its account is `status/C8-LI.md`; I checked each claim against the code and the R12 captures.
- **The lead's work in my areas**:
  - the guarded approval migration `supabase/migrations/20261202130000_lesson_report_approval_guard.sql` (NOT pasted live) and its suite, `scripts/pgtest/lesson-reports.test.mjs` section G;
  - `58633df9` (toasts at the top), and the `UnderlineTabs` observer, the `MOTION_SYSTEM.md` row and the `_headers` comment;
  - the preview schema (`7dcf15dc`) and the integration commit `a2cfa2d5`.
- **Another session's**, in range: the Lark mics step reading "Stopped" for an abandoned import (`8c9f1101`, `src/lib/lessonWorkspace.ts`). It is theirs, not C8's; I judge it in its own finding.

**Motion was judged from the code, not seen.** Under the read-only brief I ran no suite, type-check, build or preview, and made no request to the deployed site. Nothing in the CSP path changed since R11 except a comment (`public/_headers:11-12`; `index.html` untouched), so R11's live check of the hashes stands.

### What the captures show and do not show

I measured and hashed all 19 R12 LI captures and the one auth capture, and looked at every one I rely on. No two are byte-identical. The 390 images are a 520 x 864 phone frame (screen x=65-455).

**Seen for the first time:**

- **The phone bar on the first screen in every state** at 390: approved, rebuilt, refused, fix (`phone-first-*-390.png`). And approved at 768 (`phone-first-approved-768.png`).
- **The stale approval**, five ways, at 1280:
  - the replace dialog naming who and when (`stale-replace-1280.png`);
  - approved meanwhile with nothing new: no dialog, the strip focused (`stale-approved-1280.png`);
  - the check failing (`stale-check-failed-1280.png`);
  - the dialog's own re-check stopping (`stale-dialog-stopped-1280.png`);
  - the database's refusal (`stale-db-refused-1280.png`).
- **"What was recorded" and the page's end** (`record-what-1280x2000.png`), with the region closed.
- **The stopped upload's new words** (`processing-stopped-1280x1400.png`).
- **The list, the pilot and Voices at 390** (`list-390.png`, `monitor-390.png`, `voices-390.png`), promised for three rounds.
- **Voices failed with one retry** (`voices-fail-1280.png`); **sign-in's access card** at 390 (`signin-390.png`).

**Promised but not on screen:**

- **The Approve section after a refusal: fifth round.** `refused-approve-1280.png` and `refused-approve-390.png` are not folded. They show the strip, "Built from" and "The lesson" (Title fields at y=853-900), not Approve and share. The plan in `preview/visual-ux/screens/c8li.ts:153` ends with the fold, so the image was taken before it ran or the fold did not hold. The error at Approve and share, with its Details, is still **judged from code**.
- **`stale-db-refused-1280.png` cannot show which check stopped the approval.** It is the same picture as `stale-dialog-stopped-1280.png` except the time (09:41 / 09:42), by design: both paths end in `WORDS.approvedWhileOpen`. The database path rests on the suites (`lesson-report-approval.test.mjs:218-223`; `lesson-reports.test.mjs:458-467`).
- **Not delivered**, though `C8-LI.md` lists them:
  - the stale states at 390 (replace, approved, check failed);
  - `c8li-stale-check-failed-approve` (folded to Approve and share);
  - the rebuilt, refused and fix bars at 768;
  - the pilot, the list and Voices at 1280;
  - Voices dark;
  - Voices failed at 390.
- `phone-first-approved-768.png` is 768 x 900, not the promised 768 x 1024 (second round).
- **No dark-mode capture at all** this round.
- **Sign-in** is captured at 390 only. Reset, claim, feedback and the loader / offline / error screens were not recaptured; R9's and R8's judgments of them stand.

## 1. Verdict

- Lesson workspace (`/teacher/lesson-report/:id`): **86.4/100 - NEEDS REFINEMENT** (R11 83.4, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **93.4/100 - PASS** (R11 89.4, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **92.0/100 - NEEDS REFINEMENT** (R11 90.4, bar 95)
- Sign-in, reset, claim (and the bare address): **92.6/100 - PASS** (R11 89.6, bar 92)
- System screens and the public feedback form: **90.4/100 - NEEDS REFINEMENT** (R11 90.4, bar 92)

**The lead's question: can any path still approve over an approval the page did not just read?**

- **From the new page: no, as far as the code and five captures show.**
  - The page reads the approval when it comes back into view (`useLessonReport.ts:150-170`).
  - It reads again before any dialog, and decides the dialog from that answer (`TeacherLessonReportReview.tsx:429-466`).
  - The dialog's own button reads once more and stops if the approval moved (`:473-479`).
  - It sends the time it just read to the guarded function (`:489`; `lessonReportApproval.ts:341-349`).
  - Two narrow exceptions while the migration is not pasted: the one round trip between that last read and the write; and a misattribution when the page's own approval time cannot be read (Minor 1).
- **From anything else: yes, until a revoke the migration does not contain.**
  - `approve_lesson_report` stays granted to every signed-in account, takes no lock and checks nothing.
  - The suite pins that it stays open: "the old call still works" (`lesson-reports.test.mjs:481`).
  - The app has no update prompt: only `lazyRetry` reloads, and only on a failed chunk. So a tab of the previous bundle left open across the deploy keeps R11 Major 1's exact path, before the paste and after it.
  - On the deployed candidate the migration is not live, so nothing in the database checks yet.
  - I rate this Minor 1: the page is fixed; what remains is hardening with an end date. It is the first thing to do once the owner has pasted.

**What C8 did, and it is real:**

- **R11 Major 1 is fixed in the page, and seen.**
  - The replace dialog names who and when ("While this page was open, Thầy Phạm Văn Sơn approved this report on 2 Dec 2026, 09:38.", `stale-replace-1280.png` y=297-333).
  - "Approved meanwhile, nothing new" opens no dialog and focuses the strip (`stale-approved-1280.png` y=503-683).
  - A failed check withdraws Approve and says so (`stale-check-failed-1280.png`).
  - The dialog's own re-check sends nothing (`stale-dialog-stopped-1280.png`).
- **R11 Minor 1 is fixed at 390 in all four states, and seen.** The bar pins with its words and button on the first screen (`phone-first-*-390.png`).
- **Minors 3, 5 and 8 are fixed, seen. Minors 2 and 4 are mostly fixed.**
- **The lead fixed the tab line's start and the motion row**, and made the `_headers` comment honest.

**What keeps three scores under their bars:**

1. **The database half is written but opt-in and not live** (Minor 1). Its refusal is SQLSTATE 40001, which PostgREST answers as HTTP 500 and drivers read as "retry the transaction".
2. **The stale-approval states have rough edges:**
   - after "approved somewhere else", the dialog keeps its first-time title and a live "Approve and share" that can only fail again (Minor 2);
   - the header chip says "not yet" beside "Could not check" (Minor 3);
   - "See why" twice on the refused phone screen (Minor 4);
   - the rebuilt title still invites the loss its bar warns about (Minor 5);
   - a refusal keeps Approve alive over an approval made since (Minor 8);
   - on a desktop an approval detected in the background changes the page silently for a screen reader (Minor 7).
3. **Phone geometry:** the sticky scope moved up but the bar kept its 32 px margin. On a 375 x 667 phone the rebuilt bar's Approve again is still below the first screen. This is computed from the 390 capture, not captured (Minor 6).
4. **Carried:**
   - the talk-time sentence worded two ways;
   - the playhead sentence;
   - press compression keyed to the OS;
   - the shell strip's hard cut;
   - the pale mark, the round mark, the reset arrow;
   - `DetailsDisclosure` outside the kit;
   - `MOTION_SYSTEM.md` §6;
   - the CSP suite that still does not exist.

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:**<br>- The dialog's date no longer breaks ("on 2 Dec 2026, 09:38." whole, `stale-replace-1280.png` y=333; `Dated`, `ReportReadiness.tsx:46-63`).<br>- The danger dialog leads with who and when, then the loss (y=297-417).<br>- The fix bar is one line and one button (`phone-first-fix-390.png` y=775-844).<br>**Against:**<br>- One dialog line still wraps about 85 px short of the others ("…their own / child's part.", x≈755 against x≈838, `stale-replace-1280.png` y=447-473; `stale-dialog-stopped-1280.png` y=310-336).<br>- "Stopped with the recording" is drawn in the done tone: green check, leaf word (`processing-stopped-1280x1400.png` y=716).<br>- "Approved 1 Dec 2026, 21:00" three times on one phone screen (`phone-first-approved-390.png` y=318, 583-608, 821).<br>- The talk-time and playhead sentences are carried.<br>(Minor 9) |
| Information hierarchy and usability | 15 | 4 | 12.0 | **Good:**<br>- The approved note now warns before the edit, not after ("To change it, you start again from the AI's draft…", `lessonWorkspace.ts:1664-1667`).<br>- "Changed: approving replaces the approved report" for an edited reopened report (`:1826`).<br>- One retry name, "Check again" (`stale-check-failed-1280.png` y=520-564).<br>**Against:**<br>- The dead primary after "approved somewhere else" (Minor 2).<br>- The header chip contradicts the strip (Minor 3).<br>- "See why" twice on one phone screen (Minor 4).<br>- The rebuilt title still says "approve again to share it" (Minor 5).<br>- One download under two names (Minor 9). |
| Animation and interaction (code) | 15 | 4 | 12.0 | **Good:**<br>- The new strip line and the bar's replace line are `AT_ONCE` (`ReportReadiness.tsx:179, 252`).<br>- "Checking…" is in words with a still hourglass, never a spinner (`:109-114`).<br>- `showStrip` scrolls smoothly only at "full" (`TeacherLessonReportReview.tsx:588-595`).<br>- The tab line's start is now right on a neighbour's resize (lead, `UnderlineTabs.tsx:95-99`).<br>**Against (carried):**<br>- press compression `motion-safe:active:scale-[0.98]` (`button.tsx:50`);<br>- the shell's `*` colour transition, both keyed to the OS only. |
| Functional completeness | 15 | 5 | 15.0 | **R11 Major 1 is closed in the page**, by three reads and a guarded call (§1). The suites render the stale states on the real page, per the builder; read, not run.<br>**R11 Minor 3 is fixed** ("21 min reached the server; nothing more is uploaded.", `processing-stopped-1280x1400.png` y=741).<br>**Residue, all Minor:**<br>- the database half not live and opt-in (Minor 1);<br>- a refusal outliving an approval made since (Minor 8). |
| Navigation and discoverability | 10 | 5 | 10.0 | - "See why" lands on Approve and share (from code).<br>- The strip is brought into view with focus when the pressed button disappears (`stale-approved-1280.png`, the ring at y=501-685).<br>- Back is unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | **Good:** the bar pins on the first 390 screen in all four states, and at 768 approved (`phone-first-approved-768.png` y=853).<br>**Against:**<br>- On a 375 x 667 phone the rebuilt bar still cannot pin (Minor 6, computed).<br>- The 768 captures are 768 x 900 again; rebuilt, refused and fix at 768 were not delivered.<br>- The shell strip's hard cut ("Leve", `phone-first-approved-768.png` x=721-748, y=106).<br>- No real iPhone. |
| Accessibility | 7 | 5 | 7.0 | - Focus opens on "Not yet" and returns there after a stop (`stale-dialog-stopped-1280.png` y=595-637, the ring).<br>- "Check again" is named in full for a screen reader (`ReportReadiness.tsx:120-127`).<br>- The strip takes focus when Approve vanishes.<br>- Minor: a background approval is silent on a desktop (Minor 7). |
| Performance | 5 | 4 | 4.0 | - A `structuredClone` of the draft per keystroke (`TeacherLessonReportReview.tsx:353`).<br>- Until the paste, every approval first gets a 404 (PGRST202) and then a second call (`lessonReportApproval.ts:343-346`).<br>- The focus refetch is one row, which is fine. |
| Design consistency | 5 | 4 | 4.0 | - `DetailsDisclosure` is still outside the kit.<br>- `voiceGroupsFrame.ts`.<br>- The talk-time sentence worded two ways (`lessonMonitor.ts:65` against `LessonRecord.tsx:175`).<br>- Two names for one download (`TeacherLessonReportReview.tsx:1003` against `:1145`).<br>- A third date form in Processing, another session's (Minor 11). |
| **Total** | | | **86.4** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20.0 | **R11 Minor 5 is fixed, seen at 390:** "Read it here ›" at x=321-411 on a lesson-linked row (y=574) and on an unlinked one (y=749). "Open lesson report" sits on its own line under the row's words (y=629; `TeacherLessonReports.tsx:153-188`). The list at 390 is clean, one card and one chevron (`list-390.png` y=614-766). |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged and right: the privacy sentence first, "took you 6 min to read", "Not linked to a lesson: opens here, with everything it supports" (`monitor-390.png` y=403-808). |
| Animation and interaction (code) | 15 | 4 | 12.0 | VoiceGroups' frozen spinner is still another session's (`VoiceGroups.tsx:157`). |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged: each row says which page it opens. |
| Responsive behaviour | 8 | 4 | 6.4 | **Seen at 390 at last.**<br>**Against:** a row title breaks its date between month and year: "Flyers Comets · 29 Nov / 2026" (`monitor-390.png` y=693-719). C8 kept dates whole on the report page (`Dated`) but not here (Minor 10). |
| Accessibility | 7 | 5 | 7.0 | Unchanged: links named with their lesson; 44 px targets; the disclosure's `aria-expanded`. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 4 | 4.0 | Still two arrow forms on one page. The header's "All lesson reports →" is the kit's text glyph (`TextLink.tsx:27-31`, used at `TeacherLessonReports.tsx:84`); the row's "Open lesson report" is now an icon `ArrowRight` (`:187`). C8 moved away from the kit's form, not to it (Minor 10). |
| **Total** | | | **93.4** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Seen at 390:** the six region tiles in two columns, each with a status word and icon (`voices-390.png` y=494-692).<br>**Against (carried, others'):**<br>- Refresh sits under the description, not beside the title (`PageHeader`, lead-only).<br>- The sidebar's "CLASSES & LESSONS" label is clipped under the brand block (`voices-fail-1280.png` y=70-82; the shell's). |
| Information hierarchy and usability | 15 | 5 | 15.0 | **R11 Minor 8 is fixed, seen:** while the read has failed the header offers no Refresh; "Try again" in the error is the one way on (`voices-fail-1280.png` y=380-424; `VoiceObservatory.tsx:69-70, 94`). |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged. |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. The failure still names where it broke, behind "Details for the developer". |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8.0 | Seen at 390: no overflow; the tiles keep their words; the bar is stated in full (`voices-390.png` y=740-844). |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 5 | 5.0 | One disclosure, one retry. |
| **Total** | | | **92.0** | |

### Sign-in, reset, claim and the bare address (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **R11's orphan is fixed, seen:** "Use the code on your card to set a / new password." (`signin-390.png` y=738-757; `Auth.tsx:520-521`, `text-pretty`).<br>**Against (carried):**<br>- the pale mark (x=82-125, y=25-63);<br>- the reset page's arrow (`ResetPassword.tsx` unchanged since `442edf6b`). |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged. |
| Animation and interaction (code) | 15 | 5 | 15.0 | **R11 Minor 6 is fixed in the code** (lead):<br>- the line's last spot is refreshed when any tab resizes, so a neighbour's count no longer leaves a stale start (`UnderlineTabs.tsx:95-99`);<br>- the motion row now says what the code does: calm slides, Off and an OS reduced-motion request jump (`MOTION_SYSTEM.md:80`; `UnderlineTabs.tsx:53`).<br>The tab line is a FLIP on Web Animations at `tab`, and the form fade never runs on first paint or at Off.<br>**Residue, documentation only:** §6 still reads "framer-motion 12 is the only motion library" (`MOTION_SYSTEM.md:95`), and Auth's fade has no row. |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. No inline script changed, so R11's live check of the preload and theme hashes stands. |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8.0 | Seen at 390. |
| Accessibility | 7 | 4 | 5.6 | R9's reason stands ("nothing exceptional"); not re-examined. |
| Performance | 5 | 4 | 4.0 | The A41 gates are still missed (`PERFORMANCE_REPORT.md` 6.3). |
| Design consistency | 5 | 4 | 4.0 | The shell's round `/favicon.jpg`. The CSP comment is now honest, but nothing holds two of the four hashes (R11 Minor 7, the lead's). |
| **Total** | | | **92.6** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | The pale mark. Not recaptured. |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged. The loader, offline and error screens are still not captured. |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. Toasts now sit at the top. On a public page `--hec-sticky-top` is unset, so they sit 8 px from the top (`sonner.tsx:24-26`). |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | The loader, offline and error screens are unseen at 390 (fourth round). |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | The 60 KB mark. |
| Design consistency | 5 | 5 | 5.0 | Unchanged. |
| **Total** | | | **90.4** | |

## 3. R11 findings: status

| R11 finding | State in R12 | Evidence |
|---|---|---|
| Major 1: a page opened before an approval made elsewhere approved over it behind the first-time dialog | **Fixed in the page, seen; the database half written, not live, opt-in (new Minor 1)** | `useLessonReport.ts:150-198` (`staleTime: 0`, `refetchOnWindowFocus`, a `focus` listener with cleanup, `useReadApprovalNow` with a 15 s cap); `TeacherLessonReportReview.tsx:419-519` (a read before any dialog, another in the dialog's button, the expected time sent). `isPending` for loading (`:370`). Seen: `stale-replace-1280.png`, `stale-approved-1280.png`, `stale-check-failed-1280.png`, `stale-dialog-stopped-1280.png`, `stale-db-refused-1280.png` (the last shows the outcome, not which check stopped it). New residue: Minors 1, 2, 3, 7, 8. |
| Minor 1: the phone bar could not rise above the draft's top + 32 px | **Fixed at 390x844, seen; not on a 375x667 phone (new Minor 6, computed)** | The bar is now the last child of `[data-approval-scope]`, which starts at the strip (`TeacherLessonReportReview.tsx:630, 1086-1095`). Seen: approved (`phone-first-approved-390.png` y=797-844), rebuilt (y=680-844, with the replace line and Approve again), refused (y=723-844), fix (y=775-844), approved at 768 (y=853). It is still a later sibling in a `space-y-8` box, so the 32 px margin and its cap remain. |
| Minor 2: the approved page's advice led into the loss; the dialog asserted corrections; no way to see what families see | **Mostly fixed** | The approved note (`lessonWorkspace.ts:1664-1667`); "Changed: approving replaces the approved report" (`:1826`); "Any corrections" everywhere (`:1597, 1655, 1756`); "Download what families see" reads the approved version (`ClassReportDownload.tsx:78-95`). **Not fixed:** the REBUILT title still says "approve again to share it" (new Minor 5). Loading the approved version back into the editor still needs backend. |
| Minor 3: "Upload: Will not happen" beside "21 min of audio were saved" | **Fixed, seen** | "Upload — Stopped with the recording — 21 min reached the server; nothing more is uploaded." (`processing-stopped-1280x1400.png` y=716-741; `lessonWorkspace.ts:338-350`). New nit: drawn in the done tone (Minor 9). |
| Minor 4: words and small craft | **Mostly fixed** | **Fixed, seen:**<br>- the check failure is short, says what is safe, with one retry, "Check again" (`stale-check-failed-1280.png` y=520-587);<br>- the dialog's date stays whole (`stale-replace-1280.png` y=333);<br>- "Show me the first" is desktop-only (`phone-first-fix-390.png`: absent from the strip, "Show me" in the bar).<br>**Fixed in code:** "this draft" once per line (`lessonWorkspace.ts:1729, 1756`).<br>**Not fixed:**<br>- the talk-time sentence (C8 says so);<br>- one dialog line still wraps short (Minor 9).<br>**New:** the header chip contradicts the check's failure (Minor 3). |
| Minor 5: pilot rows' actions in two places, two arrow forms | **Fixed for the places, seen at 390; the arrow forms not (Minor 10)** | `monitor-390.png` y=574 and y=749 (one right edge); `TeacherLessonReports.tsx:153-188`. The header's kit `TextLink arrow` (text "→") against the row's icon arrow. Not recaptured at 1280. |
| Minor 6 (lead): the motion contract's calm cell; §6; the tab line's start on a move | **Partly fixed** | Fixed: the row (`MOTION_SYSTEM.md:80`) and the start, by observing every tab (`UnderlineTabs.tsx:95-99`, deps `[active, items.length]`). Not fixed: §6 (`:95`) and a row for Auth's fade. |
| Minor 7 (lead): the `_headers` comment named a suite that does not exist; one of four hashes tested | **The comment is fixed (R11's second option); the risk is not** | `public/_headers:11-12` now says no suite holds the theme-boot and `onerror` hashes, and to recompute them by hand. Still only the preload's pin is tested. |
| Minor 8: sign-in's orphan; Voices' two retries | **Fixed, both seen** | `signin-390.png` y=738-757; `voices-fail-1280.png` (no Refresh, one Try again). |
| Process: the refused Approve section; the Recording region's end; 390 captures; 768 x 1024 | **Partly** | Seen: the Recording region's end (`record-what-1280x2000.png` y=780-955) and the list, pilot and Voices at 390. Not seen: the refused Approve section (fifth round, not folded), 768 x 1024 (900 again), dark mode (none). |
| R11 process note: a toast covered the classroom-tools tab | **Resolved by the lead** | Toasts sit at the top under the sticky header (`sonner.tsx:24-26`). |
| R9 Minor 8: the reset arrow | **Not fixed** | `ResetPassword.tsx` unchanged since `442edf6b`. |
| R5 Minor 8: the playhead's two sentences | **Not fixed (code)** | `SpeakerStrip.tsx:144`. Folded out of `record-what-1280x2000.png`. |
| R5 Minor 9: the shell strip clipped | **Not fixed, seen** | "Leve" cut hard with no fade (`phone-first-approved-768.png` x=721-748, y=106); the workspace's own tabs fade ("Proces", x=677-718, y=472). |
| R5 Minor 13 / 14: the paper mark; the round mark | **Not fixed, seen** | `signin-390.png` x=82-125; every 1280 capture, top-left. |
| Press compression keyed to the OS | **Not fixed** | `button.tsx:50`. |
| `DetailsDisclosure` outside the kit; `voiceGroupsFrame.ts`; VoiceGroups' saving mark; `recordedLessonState.ts` raw reasons | **Not fixed (lead / other owners)** | Unchanged. |

## 4. New findings, most severe first

No Blocker. No Major: R11 Major 1's path is closed in the page, and what is left of it is hardening (Minor 1).

### [Minor] 1. The database guard is opt-in and not live: the unguarded approval stays open to every signed-in account, and the guard's refusal is an HTTP 500

Evidence (code; the migration is not pasted, so nothing here was run live):

- **The old function stays callable and unlocked.**
  - `20261202130000_lesson_report_approval_guard.sql:15-17` leaves `approve_lesson_report` "NOT changed (same signature, same body, same grants)".
  - The advisory lock is taken only inside the new function (`:44`). The old one checks nothing and takes no lock.
  - The suite pins the open door: "G: the old call still works" (`scripts/pgtest/lesson-reports.test.mjs:481`).
  - The page falls back to it on PGRST202 (`src/lib/lessonReportApproval.ts:345-346`).
- **Old tabs.** The app has no update prompt (only `lazyRetry` reloads, on a failed chunk). A lesson report tab of the previous bundle, left open across the deploy, still reads the approval once and calls `approve_lesson_report` directly. That is R11 Major 1's exact path, and the paste does not close it.
- **Before the paste, one narrow path in the new page.**
  - The page's own approval time comes from the guard's answer, or else from a read right after (`TeacherLessonReportReview.tsx:503-509`).
  - If that read fails too, `nextIsOwn` takes the NEXT new approval time as the page's own (`:300`), and `hereFor` treats any time as this page's while `ownAt` is null (`:315`).
  - So an approval made elsewhere in that gap is taken for the page's own. A later edit then approves over it behind the plain "Approve this report again?" dialog.
  - Rare (two failed reads and another approval in between), and impossible once the guard answers `approved_at`.
- **The refusal's code.**
  - `ERRCODE = '40001'` (`:50, 54`) is `serialization_failure`. PostgREST answers the `40` class with HTTP 500, so every refusal is logged as a server error.
  - Drivers and poolers read 40001 as "retry the whole transaction". The page does not retry, and a retry would be refused again, but the code says the wrong thing.
  - The suite does not assert the code (`lesson-reports.test.mjs:461, 465` match the message only).
- **The suite can skip itself.** Section G runs `if (GUARD_MIG)` (`:440`). A renamed file skips it in silence instead of failing. The lock cannot be exercised in the in-process Postgres (one connection), so it is untested.

Why it matters: the question was "can any path still approve over an approval the page did not just read?". The page now answers no. The database still answers yes to any caller that does not opt in, and a teacher's two-day-old tab is such a caller.

Fix:

- **Owner:** paste `20261202130000` (the paste file is `docs/sql/PASTE-2026-12-02-approval-guard-and-journal-invitations.sql`).
- **Once the new bundle has been live a day or two**, a follow-up migration, with the page's fallback dropped in the same change:
  - `REVOKE EXECUTE ON FUNCTION public.approve_lesson_report(uuid, jsonb, jsonb, jsonb, uuid[], jsonb) FROM authenticated;`
  - `service_role` keeps it; the guard calls it as its definer.
  - Change "G: the old call still works" to "a signed-in caller cannot call the unguarded approval".
- **Use PostgREST's status code for a conflict:** `USING ERRCODE = 'PT409'`, which answers HTTP 409, keeping the `APPROVAL_CHANGED` prefix. `isApprovalChanged` already matches the prefix (`lessonReportApproval.ts:323-328`). Assert the code in section G.
  - `20261202130000` is on main, so AGENTS.md forbids editing it. This goes in the follow-up migration (`CREATE OR REPLACE` of the guard), or in a new file that replaces it before the owner pastes, with the paste file changed to match.
- **Make the suite fail, not skip:** `if (!GUARD_MIG) { fail("G: migration 20261202130000 not found") }`.

Files: `supabase/migrations/` (a new file), `scripts/pgtest/lesson-reports.test.mjs`, `src/lib/lessonReportApproval.ts`.

### [Minor] 2. After "approved somewhere else", the dialog keeps its first-time title and a live "Approve and share" that can only fail again

Evidence:

- `stale-dialog-stopped-1280.png` and `stale-db-refused-1280.png`:
  - the title still reads "Approve and share this report with families?" (y=264-276);
  - the failure says "Nothing was sent: this report was approved somewhere else while this was open. Press Not yet to see who approved it and when, then decide." (y=477-546);
  - the filled navy "Approve and share" stays enabled beside "Not yet" (y=595-637).
- Pressing it again re-reads and throws the same sentence: the dialog's `approvedAt` can never match the new approval (`TeacherLessonReportReview.tsx:479`).
- The action label changes only for `approveFailure` (`:1193`), which this path does not set (`:492-497`).

Why it matters:

- The strongest control in the dialog is one that cannot work, and the words beside it say to press the other one.
- Its title still describes a first approval. The truth is now "replace Thầy Sơn's", which this dialog never says in its title, tone or button.
- A teacher who presses it twice learns nothing new.

Fix:

- Do not leave the teacher in this dialog. In `confirmApprove`, on the approval having moved (the dialog's own check and `isApprovalChanged`):
  - set a page state `stoppedForApproval = true`;
  - RESOLVE instead of throwing, so the shared dialog closes as on success;
  - call `showStrip()`.
- The strip then says the notice ("While this page was open, … approved …") with "Nothing was sent." after it. The next Approve opens the right dialog (replace, naming who) or none.
- `ConfirmDestructiveDialog` is shared (35 callers), so the fix belongs in the page, not there.
- Add a case to `lesson-workspace.test.mjs`: after the stop, no element with the action label is in the document.

File: `src/pages/TeacherLessonReportReview.tsx`.

### [Minor] 3. When the check fails, the header still says "Approval for families: not yet"

Evidence:

- `stale-check-failed-1280.png`:
  - the header chip "Approval for families: not yet" (y=373);
  - under it, the strip in danger red, "Could not check whether this report was approved" / "Approve waits until it can check; nothing was sent." (y=542-587).
- The chip comes from the workspace's own read (`LessonWorkspace.tsx:116-121`, `lessonWorkspace.ts:414-420`). Only an approval made elsewhere reads it again (`readWorkspaceAgain`, `TeacherLessonReportReview.tsx:303`); a failed check does not (`:434-438`, `:379`).
- C8's account says the chip reads "could not be checked". That holds only when the workspace's own read failed, not here.

Why it matters: the page states a fact ("not yet") in the line it has just said it cannot vouch for. The teacher reads "not yet", not "could not check". This is the truth rule ("a failed read that looks like nothing here").

Fix:

- When the check fails (the `catch` in `onApprove` and in `retryApproval`), also call `readWorkspaceAgain()`. A dead network then fails that read too, and the chip says "could not be checked"; a live one makes it agree.
- And pass the page's knowledge down, so the chip never contradicts the strip: `<LessonLifecycleChip sessionId={sessionId} approvalUnknown={!approvalKnown} />`. The chip then draws the approval step's "Could not be checked" word while `approvalUnknown`.

Files: `src/pages/TeacherLessonReportReview.tsx`, `src/components/lessonWorkspace/LessonWorkspace.tsx`.

### [Minor] 4. The refused phone screen says the refusal twice and offers "See why" twice

Evidence:

- `phone-first-refused-390.png` (and `refused-approve-390.png`):
  - the strip: "Not approved yet: the last try was refused" (y=531-556) and "See why" (y=599);
  - the bar: "Not approved yet: refused" with "See why" (y=758), then Try again (y=788-832).
- The strip's "See why" has no `lg` gate (`TeacherLessonReportReview.tsx:607-611`). C8 removed exactly this duplication for "Show me the first" (`:604-606`) and R10 removed it for Approve.

Why it matters: two identical links one thumb apart on the first screen, the same thing R10 Minor 8 and R11 Minor 4 asked to remove.

Fix: `<QuietAction className="hidden lg:inline-flex" onClick={goToApprove}>See why</QuietAction>` in the strip, as for "Show me the first". Below `lg` the bar's "See why" is the one way to the error.

File: `src/pages/TeacherLessonReportReview.tsx`.

### [Minor] 5. The rebuilt title still invites the loss its bar warns about; one loss is worded four ways

Evidence:

- **The rebuilt state is always the "lost" case.** `rebuilt` requires `!approvedHere` (`lessonWorkspace.ts:1724-1725`), and `approvalReplaces` is then "lost" (`:1645-1648`).
- **Yet its title reads "Rebuilt since it was approved: approve again to share it"** (`:1773`; `phone-first-rebuilt-390.png` y=583-608). R11 Minor 2's renamed title went only to the edited state (`:1826`).
- **The same loss, four phrasings on one page:**
  - "…with this draft, which does not have any corrections made then." (strip, `:1756`);
  - "…with this draft, which does not have any corrections made to their version." (bar and Approve and share, `:1655`; `phone-first-rebuilt-390.png` y=724-771);
  - "…without any corrections made then: approving again replaces that version." (edited, `:1829`);
  - "Any corrections made to that report are not in this draft, so families will no longer see them." (dialog, `:1597`).

Why it matters: the title is the first thing read and the one instruction. It still points at the loss that the bar under it warns about.

Fix:

- The rebuilt title for someone who can approve: "Rebuilt: approving replaces the approved report". Keep "not shared with families yet" for a TA.
- One exported sentence for the loss (for example `LOSS_WORDS = "This draft does not have any corrections made to the version families see."`), used by the strip, the bar, Approve and share and the dialog.
- Update the cases in `lesson-workspace.test.mjs`.

File: `src/lib/lessonWorkspace.ts`.

### [Minor] 6. On a 375 x 667 phone the rebuilt bar still cannot pin on the first screen (computed, not captured)

Evidence:

- **The bar is a later sibling in the `space-y-8` scope** (`TeacherLessonReportReview.tsx:630`, the bar at `:1086-1093`), so it keeps `margin-top: 2rem`. A sticky box's margin box stays inside its containing block, so its top can never rise above the strip's top + 32 px. This is R11's mechanism, moved up the page, not removed. R11's first fix (`!mt-0`) was not applied.
- **From `phone-first-rebuilt-390.png`:**
  - the strip's top is at y≈553;
  - the bar is 164 px tall (y=680-844), with its replace line and a full-width button;
  - pinned, it needs a screen at least 553 + 32 + 164 ≈ 749 px tall.
- **On a 375 x 667 phone** (an iPhone SE or 8, inside the brief's 375 px):
  - the bar's top stops at about y=585;
  - "Approve again" sits at about y=690-735, below the first screen;
  - the refused, fix and approved bars still fit there (533 + 121, 533 + 69, 585 + 47 are all under 667).
- At 375 px wide the words wrap more, so this is the optimistic case.

Why it matters: it is R11 Minor 1 again for the one state that matters most for R10 Major 2. The teacher of a rebuilt report reads "approve again to share it" with no button on the first screen.

Fix:

- `!mt-0` on the bar (`ReportReadiness.tsx:242`), giving Approve and share its own bottom margin.
- Below about 740 px tall (`[@media(max-height:740px)]:`), the bar's replace line becomes one short line ("Replaces families' version"), with the full sentence still in the strip and the dialog.
- Gain the last 50 px by letting Rebuild and the download share one row on a phone: a shorter label, see Minor 9.
- Capture `c8li-phone-first-rebuilt` and `-refused` at 375 x 667, and at 768 x 1024, and check each image against its line before handing it over.

Files: `src/pages/TeacherLessonReportReview.tsx`, `src/components/lessonReports/ReportReadiness.tsx`.

### [Minor] 7. On a desktop, an approval detected in the background changes the page silently for a screen reader

Evidence:

- C8 makes the approval change under an open page: on focus or visibility (`useLessonReport.ts:150-170`). The strip then flips, for example from "Ready to approve" to "Approved for families on …" with "While this page was open, … approved this report", and the Approve buttons go.
- **The strip is deliberately not a live region** (`ReportReadiness.tsx:155-160`), and the bar's live region is `lg:hidden` (`:242, 246`). At 1024 px and wider nothing announces the change.
- Only pressing Approve moves focus to the strip (`showStrip`).

Why it matters: a screen-reader teacher who returns to the tab is not told that someone else approved the report, or that the button they were about to use has gone.

Fix: in `ReadinessStrip`, an `sr-only` `role="status"` (`aria-live="polite"`) that holds only the `notice` sentence, at every width, so it is spoken once when it first appears. The bar keeps the state on phones. The two say different things, so nothing is said twice.

File: `src/components/lessonReports/ReportReadiness.tsx`.

### [Minor] 8. A refusal keeps Approve alive over an approval made after it

Evidence:

- "Approved, nothing new" applies only when `!i.refused` (`lessonWorkspace.ts:1784`).
- `approveFailure` is cleared only when a draft loads or an approval succeeds (`TeacherLessonReportReview.tsx:330, 516`), not when a newer approval is read.
- `onApprove` decides from the same inputs with `refused: true` (`:447-448`).
- So: the teacher's approval is refused; someone else approves; the teacher, with NOTHING edited, still sees "Try again" in the strip and the bar, and it opens the replace dialog.

Why it matters: R10 Major 2's rule is that Approve comes back only with something new. A refusal is not something new. The replace dialog does warn, so nothing is lost silently, but the page invites the replacement of a colleague's corrected report with the raw AI draft.

Fix: keep the approval time with the refusal (`setApproveFailure({ detail, approvedAt: approvedAtNow })`). Wherever a read returns a different approval time (the `meanwhile` effect and `onApprove`'s fresh read), clear the refusal before deciding. An unedited draft then reads "approved", with nothing to approve; an edited one gets the replace dialog as now. Add a case.

File: `src/pages/TeacherLessonReportReview.tsx`.

### [Minor] 9. Words and small craft on the workspace

One line each, with the fix:

- **A dialog line still wraps short:** "Each family sees the class part and their own / child's part." breaks at x≈755 while the lines around it reach x≈838 (`stale-replace-1280.png` y=447-473). That is `text-pretty` avoiding an orphan.
  - **Fix:** shorten it to "Each family sees the class part and their child's part." (`lessonWorkspace.ts:1599`). It fits one line in `max-w-prose`.
- **"Stopped with the recording" in the done tone:** a green check and a leaf word for a stop (`processing-stopped-1280x1400.png` y=716; `lessonWorkspace.ts:183, 342-346`).
  - **Fix:** the word "Done", and the detail "21 min reached the server before the recorder was stopped; nothing more is uploaded."
- **"…not the version families see, which has any corrections made when it was approved."** reads as a question (`lessonWorkspace.ts:1767-1768`; `phone-first-approved-390.png` y=677-743).
  - **Fix:** "…which may include corrections made when it was approved."
- **One download, two names:** "Download all children's reports" in the header (`TeacherLessonReportReview.tsx:1145`) and "Download what families see" in Approve and share (`:1003`), both `download.run(sessionId)` over the approved version (`ClassReportDownload.tsx:78-95`).
  - **Fix:** "Download what families see" in both. It is the truer name, and shorter on a phone (Minor 6).
- **The approved phone screen says "Approved 1 Dec 2026, 21:00" three times:** chip, strip title, bar (`phone-first-approved-390.png` y=318, 583-608, 821).
  - **Fix:** the bar says "Approved for families" without the date. It keeps R11's point (the bar's words are on the first screen) without the third date.
- **A stale comment:** the bar is described as "Sticky to the bottom of the screen inside the draft" (`ReportReadiness.tsx:193-194`); it is outside the draft now.
- **Carried:**
  - the talk-time sentence worded two ways (`lessonMonitor.ts:65`, `LessonRecord.tsx:175`; C8 left it);
  - the playhead's two sentences (`SpeakerStrip.tsx:144`).

### [Minor] 10. Pilot at 390: a row's date breaks between month and year; still two arrow forms

Evidence:

- **`monitor-390.png` y=693-719:** "Flyers Comets · 29 Nov / 2026". The year sits alone on the second line because "Read it here" takes the right column.
- **Arrows:** the header's "All lesson reports →" is the kit's `TextLink arrow`, a text glyph (`TextLink.tsx:27-31`; `TeacherLessonReports.tsx:84`). The row's "Open lesson report" is now an icon `ArrowRight` (`:187`).

Why it matters: a date cut in two is what C8 fixed on the report page (`Dated`). Two arrow forms for "goes to another page" on one screen is what R11 Minor 5 asked to end.

Fix:

- Keep the date whole in the row title: `whitespace-nowrap` on the date span, or reuse `Dated`.
- One arrow form app-wide: the lead changes the kit's `TextLink` arrow to the same icon (lead-only file), or the row goes back to the kit's glyph. Not both forms on one page.

File: `src/pages/TeacherLessonReports.tsx` (the kit's `TextLink.tsx` is the lead's).

### [Minor] 11. The Lark "Stopped" step (ANOTHER SESSION's, `8c9f1101`): frozen on an open page, a third date form, and "sign in as the person who started it"

From code only; no capture shows a Lark import.

- **Frozen on an open page.**
  - "Stopped" is judged against `readAt: Date.now()` taken when the workspace was read (`useLessonWorkspace.ts:224`).
  - That query has no refetch interval and the app does not refetch on focus (`:112-136`; `App.tsx:120`, `refetchOnWindowFocus: false`).
  - So a Processing tab read 9 minutes after the last part keeps "In progress … Keep 'Add Lark mics' open" for as long as it stays open: the 7-hour "In progress" the commit fixes, on a page left open.
  - **Fix:** `refetchInterval: 60_000` while any track is importing.
- **A third date form in one panel:** "23:30 on 1 Dec" (`hanoiTimeOnDay`, with its own month table, `lessonWorkspace.ts:1984-1992`) beside the page's "1 Dec 2026, 21:00" (`hanoiDateTime`).
  - **Fix:** use `hanoiDateTime`.
- **"To carry on, sign in as the person who started it"** (`larkCarryOn`, `lessonWorkspace.ts:2014-2016`) tells an admin or a co-teacher to use someone else's account.
  - **Fix:** "The person who started it can carry on: Record & transcripts > Recorded in class, …".

Files: `src/lib/lessonWorkspace.ts` (the Lark block at its end), `src/hooks/useLessonWorkspace.ts`. These are that session's to change.

### Process notes (not scored)

- **Captures:**
  - `refused-approve-1280/390.png` are not folded, for the fifth round. The plan's last step is the fold (`c8li.ts:153`). Check that `data-preview-fold` is on "The lesson" before saving the image.
  - The stale states at 390, the 768 x 1024 bars, the pilot / list / Voices at 1280 and Voices dark were promised and not delivered.
  - There is no dark capture this round.
- **`stale-db-refused-1280.png`** shows the outcome only. To show the database path, capture the dialog's Details or a `data-` marker the page sets on `isApprovalChanged`.
- **For the lead and the TEACHER reviewer:** at 390 the classroom-tools tab (x=411-455) covers the last 12 px of the content column (right edge x=423):
  - `voices-390.png` y=773-828, beside a line that ends at x≈411;
  - `refused-approve-390.png` y=651-706, over the strip's edge;
  - `monitor-390.png` y=484-540, over the privacy box.
  A line that runs to the column's edge loses its last characters under it.
- **Ownership:** `DetailsDisclosure` into `@/components/aurelia`, `PageHeader`'s Refresh alignment, `MOTION_SYSTEM.md` §6, the CSP suite and the kit's arrow are the lead's.

## 5. What would raise each score to its bar

### Lesson workspace: 86.4 → 95 (8.6 points)

1. **Hierarchy (4 → 5, +3):**
   - Minor 2 (close the dialog when the approval moved);
   - Minor 3 (the chip follows the check);
   - Minor 4 (one "See why" on a phone);
   - Minor 5 (the rebuilt title, one loss sentence);
   - Minor 9's one download name.
2. **Craft (4 → 5, +4):**
   - Minor 9 (the short dialog line, the done tone for a stop, "may include corrections", the third date in the approved bar);
   - the talk-time sentence and the playhead sentence (carried since R5).
3. **Responsive (4 → 5, +1.6):** Minor 6, captured at 375 x 667 and at 768 x 1024 in the rebuilt, refused and fix states.
4. With those three: **95.0**. Beyond them:
   - **Animation (4 → 5):** press compression and the shell's `*` transition keyed to `useMotionLevel()` (kit and shell; the lead's).
   - **Consistency (4 → 5):** `DetailsDisclosure` into the kit; `voiceGroupsFrame.ts` gone; the talk-time sentence from one function.
   - **Performance (4 → 5):** edits without a whole-draft `structuredClone`; the PGRST202 probe dropped once the guard is live.
5. **Not scored, but it keeps R11 Major 1 closed:** Minor 1 (the paste; then the revoke and `PT409` in a follow-up migration) and Minor 8.

### Lesson reports list and pilot: 93.4 (at its bar)

Keep it there with Minor 10: the whole date, one arrow form. Recapture the pilot at 1280.

### Voices: 92.0 → 95

1. **Craft (4 → 5, +4):**
   - Refresh aligned with the title (a `PageHeader` option, lead-only);
   - the sidebar's clipped section label (the shell's).
2. Capture Voices dark, and failed at 390.

### Sign-in, reset, claim: 92.6 (at its bar)

Keep it there with:

- the CSP suite (R11 Minor 7). It is what keeps R10 Major 1 fixed: today the theme-boot and `onerror` hashes are held by nothing;
- the reset arrow (R9 Minor 8);
- the mark as an inline vector;
- `MOTION_SYSTEM.md` §6, with a row for Auth's fade.

Performance stays at 4 until A41's gates are met.

### System screens and feedback: 90.4 → 92

1. Capture the loader, offline and error screens at 390 and 1280, light and dark. If they hold, Responsive goes to 5 (+1.6 = 92.0).
2. The mark (Craft).

## 6. Genuinely good: keep it

- **The approval is a fact read at the moment it matters.** It is read on focus and on visibility (with a `focus` listener that joins a read under way and cleans up after itself), again before any dialog, and once more in the dialog's own button. Then the time just read goes to the database. Each read cancels an older one first, has a 15 s cap, and never waits on the offline pause (`useLessonReport.ts:150-198`).
- **The dialog is decided by the same function as the page** (`reportReadiness` with the fresh answer, `TeacherLessonReportReview.tsx:447`). The page and the dialog cannot disagree about what Approve would do.
- **Who and when, honestly.**
  - A teacher's name when staff may read it.
  - "you … on another page or device" for the same account.
  - Otherwise "another teacher of this class or an admin", never a guess (`lessonWorkspace.ts:1570-1577`; `useLessonReport.ts:214-256`).
- **No dialog when there is nothing to approve.** The page says so and moves focus to the strip, rather than offering a replacement nobody asked for (`stale-approved-1280.png`).
- **`isApprovalChanged` will not swallow a real serialization failure.** `{code: "40001", message: "could not serialize access"}` is a refusal, not "approved elsewhere" (`lesson-report-approval.test.mjs:234`).
- **The fallback sends the old call exactly as before**, with no added argument (`lesson-report-approval.test.mjs:211-213`), so the page ships ahead of the paste without breaking.
- **`Dated`**: one small, reusable rule that keeps a date whole without stopping the words around it wrapping.
- **The upload step tells the truth about saved audio**, and keeps "Will not happen" for a stop with nothing saved.
- **The fold-based captures reached the Recording region's end at last.** The method works when it is checked against its promise.

## 7. What I could not judge

- **Two sessions at once, and the guard in a real database:** from code and the suites' text. I ran nothing, and the migration is not live.
- **The advisory lock under real concurrency:** the in-process Postgres has one connection, so no suite exercises it.
- **The Approve section after a refusal:** not on screen at either width (fifth round); from code.
- **Which check stopped `stale-db-refused-1280.png`:** the picture is the same by design.
- **The 375 x 667 bar (Minor 6):** computed from the 390 capture's geometry, not captured.
- **The stale states at 390; the rebuilt, refused and fix bars at 768; the pilot, the list and Voices at 1280; any dark mode:** not delivered.
- **The Lark "Stopped" step:** no fixture shows it; from code.
- **Reset, claim, feedback, and the loader / offline / error screens:** not recaptured; R9's and R8's judgments stand.
- **A real iPhone:** every capture is Chromium.
- **Motion:** from code only.
- **The deployed bundle:** I did not fetch it. The ledger's claim that `useLessonReport-*.js` calls the guarded function is unverified by me.
- **Suites, type-check, lint, performance figures:** not run (read-only brief). The suites' assertions were read, not executed.
