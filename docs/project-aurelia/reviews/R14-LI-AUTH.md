# R14-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 14 (after corrective round C10 and the lead's R13 fixes)

Reviewer: independent and read-only. I built none of this and wrote none of the earlier reviews. I read the code at HEAD `f20ac6f3` (main, deployed as Cloudflare deployment `c59d6481`) in the `aurelia-cont` worktree. In scope:

- **C10-LI**, merged as `3ff57e06` (`aurelia/c10-li`, 16 commits from `d038e267`). Its account is `status/C10-LI.md`; I checked each claim against the code and the R14 captures.
- **The lead's work in my areas:**
  - `f7081d63`: `Page` measures its content column and publishes it on `<html>` (`Page.tsx`, `.hec-strip-col` in `index.css`, `Layout.tsx:741-747`); `SectionTabs` observes its list and waits for the fonts; dialogs on `--hec-motion-overlay` (280 ms in) and `--hec-motion-menu` (180 ms out); a toast's height at once; the default button no longer scales at Off;
  - `38840a59`: the shell's section strip drawn as the kit's UnderlineTabs in Ivory (`SectionTabs.tsx:58-91`).
- **A fact given by the lead, which I did not re-check:** `20261202160000` is live (4 Dec 2026, production catalog): `approve_lesson_report` is not executable by `authenticated`, and the guard answers PT409.

**Motion was judged from the code, not seen.** Under the read-only brief I ran no suite, type-check, build or preview, and made no request to the deployed site.

### What the captures show and do not show

I measured all 42 R14 captures in my area and looked at every one I rely on. Sizes: 1280 x 900; 520 x 864 (a 390 x 844 phone frame, screen x=65-455); 520 x 687 (a 375 x 667 frame, screen x=73-448); 768 x 1024; 1280 x 2000 (two long frames). Where a judgment rests on pixels I sampled the PNG's luminance column by column (no file written).

- **Delivered, and each shows its state:** the 20 LI lines of `C10-LI.md`'s shoot list except one (below), all 20 `sys` lines (the loader, offline and error screens, light and dark, 390 and 1280, plus the update, Back, Lark and recording branches: **the first time any of them was captured**), and both `auth` lines (the expired reset link).
- **Does not show its state:**
  - `c10-record-what-1280x2000.png` shows "What was recorded" folded behind its Show button (y=792-855). The monitor's talk-time sentence it was meant to show is not on screen. The sentence is seen instead in `c10-record-jump-1280x2000.png` (y=1120) and read in code (`LessonRecord.tsx:174-177`).
  - `c10-stale-db-refused-1280.png` and `c10-stale-stopped-1280.png` are **byte-identical** (md5 `c476cf77…`). In R13 they differed by two minutes. They show the outcome, not which check stopped the approval; the database's refusal rests on the code and the suites.
- **Not captured this round:** Voices (no frame at all, so Voices failed at 390, promised since R12, is still unseen); sign-in, claim and the feedback form (R12's `signin-390.png` and R8/R9's judgments stand).

## 1. Verdict

- Lesson workspace (`/teacher/lesson-report/:id`): **96.4/100 - PASS** (R13 92.4, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **96.0/100 - PASS** (R13 92.0, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **96.0/100 - PASS** (R13 96.0, bar 95; not recaptured, code unchanged)
- Sign-in, reset, claim (and the bare address): **92.6/100 - PASS** (R13 92.6, bar 92)
- System screens and the public feedback form: **94.0/100 - PASS** (R13 90.4, bar 92)

**The lead's question: can any path still approve over an approval the page did not just read? No.**

- **From the page: no, and C10 did not touch the path.**
  - `approve.mutateAsync` has one caller, `confirmApprove` (`TeacherLessonReportReview.tsx:604`). Before it, the same press reads the approval (`:583`), compares it with the approval the dialog was opened from (`sameMoment`, `:588`), and sends that read's `approved_at` exactly as PostgREST gave it (`:604`; `lessonReportApproval.ts:348`).
  - The mutation does not retry (TanStack's mutation default; the app's `retry: 1` is for queries only, `App.tsx:119-126`).
  - `useApproveReport` is the only approval hook (`useLessonReport.ts:306`), and the page is its only user.
  - C10's changes are words and timing only: `learnMeanwhile` still sets `meanwhile.at` / `.by` synchronously (`:352-359`), so `onApprove`'s `elsewhere` (`:522-524`) is decided as in C9; `stopping` gates only the strip's sentence (`:464`).
- **From anything else: no.**
  - The guard takes `pg_advisory_xact_lock` and compares under it (`20261202160000_…sql:40-51`).
  - With `approve_lesson_report` revoked from `authenticated` (`:64-67`, live per the lead), no signed-in account can reach the unguarded function. So R13's race (an old-door approval landing between the guard's read and its write) can no longer start: there is no old door to come through.
  - `service_role` keeps the old function. Nothing that runs as the service role calls it: the only mentions under `supabase/` are migrations, and none in `src/lib/mcp` or the edge functions.
  - `lesson_reports` stays SELECT-only for `authenticated`.
- **What is left is dead client code that names the old door** (new Minor 1): the PGRST202 fallback in `sendApproval` (`lessonReportApproval.ts:350-353`), three comments that still say "until the migration is pasted", and the `useApproverName` hook, which no longer has a caller. The fallback can no longer write anything: the guard exists (no PGRST202), and the old function would answer 42501, which the page reads as a refusal.

**What C10 did, and it is real:**

- **Every R13 workspace Minor (2, 3, 4, 5) is fixed. Three are seen in captures; Minor 4 is fixed in code.**
  - The notice drops a time the strip already says.
  - A failed check over an approval on record names it ("…approved again since 3 Dec 2026, 21:00").
  - The live region is atomic, and the notice is set once, with the name.
  - The phone bar says the short line at every height.
- **The two sentences carried since R5 are now one sentence each, seen** (`c10-record-jump-1280x2000.png` y=1075 and y=1120).
- **List and pilot Minor 7 is fixed, seen:** the pen, the description, and "Read it here" on the title's line in both rows.
- **System screens Minor 8 is fixed, seen in eight captures.** There is one instruction under one filled button, and no "press Back".
- **The reset arrow is fixed, seen.**
- **The lesson-reports suite fails instead of skipping** when either guard migration is missing (`lesson-reports.test.mjs:441-446`).

**What still costs points (all Minor):**

1. **The shell's section strip (the lead's file).**
   - At 768 and 390 the fade falls on the 24 px gap between labels, so no hidden tab shows any trace.
   - At 390, on the pilot, the fade dims the CURRENT tab's label and underline instead (Minor 2).
   - The lead's "at 768 the cut strip has its fade" is true of the code and invisible on screen.
2. **The error page, seen for the first time** (Minor 3):
   - it sits at the top at 1280 while the loader and offline screens are centred;
   - its third button wraps onto a row of its own;
   - "The app was updated" wears the danger icon;
   - the plain body says "Try again, or reload" above a filled Reload.
3. **Small words on the workspace** (Minor 4), and **a gap of up to 4 s after a stop** before the strip says why the dialog closed (Minor 5).

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20.0 | R13's whole plan for this row is done and seen:<br>- **the time once in the strip:** `c10-stale-approved-1280.png` has the chip (y=373) and the title (y=533), and the notice "While this page was open, Thầy Phạm Văn Sơn approved this report." (y=565) has no time; the same in `c10-stale-stopped-1280.png` y=582 and `c10-refused-then-approved-1280.png` y=565;<br>- **the bar's one short line:** `c10-phone-rebuilt-768x1024.png` has the strip's loss sentence at y=617-639 and the bar only "Approving again replaces what families see" at y=951;<br>- **one talk-time sentence and one playhead sentence** (`c10-record-jump-1280x2000.png` y=1120, y=1075).<br>**Residue (Minor 4):** "Check every line before approving" under "Nothing here needs approving"; the pilot pointer's line spacing; "Not approved again: refused". Small enough to keep 5 this round; they would cost it next round. |
| Information hierarchy and usability | 15 | 5 | 15.0 | **R13 Minor 3 is fixed, seen.** `c10-check-failed-rebuilt-1280.png` y=542 reads "Could not check whether it was approved again since 3 Dec 2026, 21:00" beside the chip "Approved 3 Dec 2026, 21:00" (y=373); the two now agree. The 390 bar says "Could not check for a newer approval" (`-390.png` y=799-821). Approve and share's note names the date (`-approve-1280.png` y=758). |
| Animation and interaction (code) | 15 | 5 | 15.0 | - The strip's lines stay `AT_ONCE`.<br>- `showStrip` is smooth only at "full".<br>- The dialog's exit is now 180 ms (`tailwind.config.ts:367`), well inside `afterDialogClosed`'s cap of about a second (`:165-173`).<br>- The `hec-in` / `hec-out` keyframes use the `translate` property, which composes with the dialog's centring transform.<br>- Off zeroes both (`index.css`).<br>Minor 5 (the wait after a stop) is a timing choice, not an animation. |
| Functional completeness | 15 | 5 | 15.0 | - The stop, the PT409 refusal and the newer approval are unchanged and still correct.<br>- The database half is live.<br>- The suite now fails, not skips, without its migrations (`lesson-reports.test.mjs:441-446`).<br>Residue: the dead fallback (Minor 1), which can no longer write. |
| Navigation and discoverability | 10 | 5 | 10.0 | "See why" lands on Approve and share. The strip takes focus after a stop (ring in `c10-stale-stopped-1280.png` y=500-680). Back is unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | **Good, seen:** 375 x 667 (Approve again y=611-655), 390, 768 x 1024.<br>**Against:**<br>- the section strip at 768 hides "Level defence" with no visible cue, and at 390 hides two tabs while dimming the current one (Minor 2);<br>- the tools tab over the strip's ring and border (`c10-stale-stopped-390.png` x=411-455, y=647-702) and over "Staff only" (`c10-check-failed-rebuilt-390.png` y=703-758): KNOWN_ISSUES B8, open. |
| Accessibility | 7 | 5 | 7.0 | - **R13 Minor 4 fixed in code:** `aria-atomic="true"` (`ReportReadiness.tsx:200`); the notice is set only once the name read has settled (`TeacherLessonReportReview.tsx:352-359, 464`), and after a stop only once the dialog has gone, with "Nothing was sent." in the same change (`:564-574`).<br>- Focus opens on "Not yet" in the replace dialog (unchanged).<br>Not verified with a screen reader. |
| Performance | 5 | 4 | 4.0 | A `structuredClone` of the whole draft per keystroke (`:419`), carried. |
| Design consistency | 5 | 4 | 4.0 | Still open:<br>- `DetailsDisclosure` outside the kit;<br>- `voiceGroupsFrame.ts`;<br>- "replace" said many ways ("approving replaces the approved report", "Approving again replaces it.", "Approving again replaces what families see", "Replace what families see", …). |
| **Total** | | | **96.4** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20.0 | **R13 Minor 7 is fixed, seen:**<br>- "Draft ready to review" wears a pen (`c10-list-1280.png` x=353-521, y=697-725; `TeacherClassReports.tsx:104`);<br>- "Read it here" is on the title's line in the linked row (y=532 against y=534) and the unlinked one (y=646 against y=646) (`c10-monitor-1280.png`);<br>- the description names the one download (`c10-list-1280.png` y=302-328). |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged and right. |
| Animation and interaction (code) | 15 | 4 | 12.0 | VoiceGroups' saving mark is still a `Loader2 animate-spin` (another session's file; a still icon at Off). |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10.0 | Each row says which page it opens. |
| Responsive behaviour | 8 | 5 | 8.0 | **Seen at 390 at last:** `c10-list-390.png` (badges wrap under the date); `c10-monitor-390.png` (the date whole, "1 Dec 2026", y=705). The strip's cue is the shell's (scored on the workspace). |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 5 | 5.0 | One arrow icon for links (`ArrowRight`), one chevron for the row's own action. |
| **Total** | | | **96.0** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20.0 | Not recaptured. No Voices file changed in `d038e267..f20ac6f3`; the shell changes (`Page`'s measured column) apply only where a section strip is drawn. R13's `c9-voices-1280.png` judgment stands. |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12.0 | Unchanged. |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8.0 | R12's 390 judgment stands. Voices failed at 390 is still not captured (promised since R12). |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 5 | 5.0 | Unchanged. |
| **Total** | | | **96.0** | |

### Sign-in, reset, claim and the bare address (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Seen:** the expired reset card at 390 and 1280. Its access-card link ends with the icon arrow (`c10-reset-expired-1280.png` x=948-960, y=703; `ResetPassword.tsx:251`).<br>**Carried:** the pale raster mark (the same frame, x=64-116, y=66-110), and the shell's different, round mark. |
| Information hierarchy and usability | 15 | 5 | 15.0 | The expired card says what happened, then one filled "Request a new link", then the access-card way out (`c10-reset-expired-390.png` y=170-662). |
| Animation and interaction (code) | 15 | 5 | 15.0 | Unchanged (`Auth.tsx` form fade, Web Animations, opacity only, never at Off). |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8.0 | 390 seen (the reset card); sign-in from R12. |
| Accessibility | 7 | 4 | 5.6 | R9's reason stands; not re-examined. |
| Performance | 5 | 4 | 4.0 | The A41 gates are still missed. |
| Design consistency | 5 | 4 | 4.0 | **R9/R13 Minor 9's arrow is fixed:** the last decorative text-glyph arrow in my area is gone.<br>**Against:** two marks (pale on the front door and the system screens, round in the shell), carried since R5. |
| **Total** | | | **92.6** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Seen for the first time:** the loader (a still brass rule, `c10-loader-1280.png` y=525); offline (`c10-offline-1280.png`); the error page in five branches.<br>**Against:**<br>- the error page sits 30 px from the top at 1280 while the loader and offline are centred;<br>- the error page's third button sits alone on a second row (`c10-error-1280.png` y=485-548; `c10-error-lark-back-1280.png` y=554-617);<br>- the update page wears the red alert (`c10-error-update-390.png` x=81-129, y=121-169) (Minor 3);<br>- the pale mark. |
| Information hierarchy and usability | 15 | 5 | 15.0 | **R13 Minor 8 is fixed, seen.**<br>- **While a Lark import runs:** a filled "Try again" and an outlined "Reload (pauses the Lark upload)", under words that say the same, and no "press Back" (`c10-error-lark-1280.png` y=275-541, `-390.png`, `-back-1280.png`, `-dark-1280.png`).<br>- **After an update:** "Reload to open it." first (`c10-error-lark-update-390.png` y=306).<br>- **While recording:** "Reload (the recording resumes)" (`c10-error-recording-390.png` y=441-501).<br>The plain page's word order is Minor 3. |
| Animation and interaction (code) | 15 | 5 | 15.0 | No spinner anywhere. The loader's fade-in is opacity on `--hec-motion-hover`, none at Off (`AppLoader.tsx:64-67`). The error page has no motion. |
| Functional completeness | 15 | 5 | 15.0 | - Try again never leaves the address while offline (`OfflineFallback.tsx:25-31`).<br>- A stale chunk is not offered Try again (`ErrorBoundary.tsx:123`).<br>- Back is drawn only with an in-app page behind it (`:111`; `c10-error-back-390.png` y=589-652 against `c10-error-390.png`).<br>- The Lark queue outlives the boundary: `LarkImportsBoot` never stops it on unmount (`LarkImportsBoot.tsx:34-38`), so "Try again first: it leaves the upload running" is true. |
| Navigation and discoverability | 10 | 5 | 10.0 | "Go to my home page" is offered except while a lesson records or Lark mics upload (`:168`). |
| Responsive behaviour | 8 | 5 | 8.0 | **Seen at 390 and 1280, light and dark, for the first time:** at 390 the actions stack full-width with the filled one first (`c10-error-back-390.png`); the Vietnamese sits under each line without collisions; nothing overflows. |
| Accessibility | 7 | 5 | 7.0 | - One `h1` per screen.<br>- `role="status"` on the loader and offline's retry line; `role="alert"` on the error page.<br>- Every action 44 px; `lang="vi"` on every Vietnamese line.<br>- Dark holds (`c10-error-dark-1280.png`, `c10-offline-dark-1280.png`, `c10-loader-dark-1280.png`). |
| Performance | 5 | 4 | 4.0 | The 60 KB mark. |
| Design consistency | 5 | 4 | 4.0 | Two system screens with the same parts (mark, icon disc, `h1`, body, actions) are placed two ways: offline in the middle of the screen (`min-h-screen`), the error page at the top (`min-h-[50vh]`) (Minor 3). The feedback form was not recaptured. |
| **Total** | | | **94.0** | |

## 3. R13 findings: status

| R13 finding | State in R14 | Evidence |
|---|---|---|
| Minor 1: the old door open until the paste, and a race with the guard; the suite skipping G/G2; the PGRST202 fallback | **Fixed where it mattered; a dead residue remains (new Minor 1)** | - **The door:** closed (the lead's live check; `20261202160000_…sql:64-67`). With it, the race.<br>- **The suite:** `ok("G/G2: the approval guard's two migrations are given …", !!GUARD_MIG && !!CLOSE_MIG, …)` (`lesson-reports.test.mjs:441-446`), so a renamed file now fails a line. G and G2 still sit under `if (GUARD_MIG)` and `if (GUARD_MIG && CLOSE_MIG)` (`:447, :492`), which is fine now that the miss is a failure.<br>- **Not done:** the fallback (`lessonReportApproval.ts:350-353`). C10 said to drop it "only after the owner's paste"; the paste is live. |
| Minor 2: the same approval time three times on one screen | **Fixed, seen** | `meanwhileNotice` (`lessonWorkspace.ts:1607-1611`) drops a time that the title or sub-line holds. `c10-stale-approved-1280.png` y=565, `c10-stale-stopped-1280.png` y=582, `c10-stale-approved-390.png` y=588-610, `c10-stale-approved-dark-1280.png`. The dialog keeps its time (`TeacherLessonReportReview.tsx:545`). |
| Minor 3: "Could not check whether this report was approved" beside "Approved 1 Dec 2026, 21:00" | **Fixed, seen** | `uncheckedWords` (`lessonWorkspace.ts:1716-1729`) feeds the strip, the bar and Approve and share. `c10-check-failed-rebuilt-1280.png` y=542, `-390.png` y=531-582 and y=799-821, `-approve-1280.png` y=758. The header chip agrees (y=373). |
| Minor 4: the notice changed after it was first said; no `aria-atomic` | **Fixed in code (one side effect: new Minor 5)** | `ReportReadiness.tsx:200`. `learnMeanwhile` (`TeacherLessonReportReview.tsx:352-359`) and `meanwhile.name !== undefined && !stopping` (`:464`). After a stop the notice waits for the dialog to leave and for the name (`:564-574`). Not verifiable from a screenshot. |
| Minor 5: the bar repeated the strip's loss sentence on a tablet | **Fixed, seen** | `ReportReadiness.tsx:281-285`: `REPLACE_SHORT` at every height, no 740 px query. `c10-phone-rebuilt-768x1024.png` (strip y=617-639, bar y=951), `c10-phone-refused-again-768x1024.png` y=951, `c10-phone-rebuilt-390.png` y=771, `-375x667.png` y=594. |
| Minor 6: at 768 the section strip hid "Level defence" with no cue (the lead's) | **Partly fixed: the code is right, the cue is still not visible (new Minor 2)** | `SectionTabs.tsx:42, 44` observe the list and wait for the fonts, so `more.right` is now true at 768. But at 768 "Exam reports" ends at x=691 in full ink (column minimum luminance 77-104) and nothing is drawn from x=693 to the strip's end at x=724 (luminance 242, the paper) (`c10-phone-rebuilt-768x1024.png`, `c10-phone-refused-again-768x1024.png`, y=96-118). The fade is paper over paper. |
| Minor 7: the rosette, "Read it here", the download's name | **Fixed, seen** | §2, list and pilot. |
| Minor 8: the error page's Lark branch | **Fixed, seen** | `ErrorBoundary.tsx:97-131`; `copy/shell.ts` `error.larkImport`, `error.larkImportChunk`, `error.reloadLark`. Eight `sys` captures, §2. |
| Minor 9: small words and documents | **Partly fixed** | **Fixed:**<br>- the reset arrow (`ResetPassword.tsx:251`; `c10-reset-expired-*.png`);<br>- the talk-time sentence (`lessonMonitor.ts:66-67`, used by `SpeakerStrip.tsx:151`, `TeacherLessonReports.tsx:293`, `LessonRecord.tsx:176`);<br>- the playhead sentence (`SpeakerStrip.tsx:145`).<br>**Not fixed:**<br>- "Not approved again: refused" (`lessonWorkspace.ts:1890`; `c10-phone-refused-again-768x1024.png` y=911). C10 left it so as not to stall a preview plan, a capture-tool reason rather than a reason about the screen.<br>- `larkCarryOn`'s missing verb (`lessonWorkspace.ts:2090`, another session's).<br>- `MOTION_SYSTEM.md:89` still describes Off in CSS as the tokens and `animate-spin` only, not the `*` rule at 0.01 ms (the lead's). |
| R12 process: the tools tab over the column's last 12 px (KNOWN_ISSUES B8) | **Open** | `c10-stale-stopped-390.png` x=411-455, y=647-702 (over the strip's ring and border); `c10-check-failed-rebuilt-390.png` y=703-758 (over "Staff only"). |
| R5 Minors 13 / 14: the paper mark; the round mark | **Not fixed** | Every capture's mark. C10: only a PNG exists, no vector artwork. |
| `DetailsDisclosure` outside the kit; `voiceGroupsFrame.ts`; VoiceGroups' saving mark; `structuredClone` per keystroke | **Not fixed (lead / other owners)** | Unchanged. |
| Captures asked for in R13 | **Mostly delivered** | **Delivered:** the failed check over an approval; the error page's Lark branch; the loader, offline and error screens at 390 and 1280, light and dark.<br>**Not delivered:** Voices failed at 390. The 768 frames show the strip, but not a cue. |

## 4. New findings, most severe first

No Blocker. No Major. The page cannot approve over an approval it did not just read, and since `20261202160000` went live, no other signed-in path can either.

### [Minor] 1. The old door is closed, but the client still carries it: a dead fallback, three stale comments and a hook with no caller

Evidence:

- **The fallback.** `sendApproval` still calls `approve_lesson_report` on PGRST202 (`src/lib/lessonReportApproval.ts:350-353`, with `APPROVE_RPC` at `:315` and `isMissingFunction` at `:318-320`). The guard exists, so PGRST202 does not come. If it ever did (a schema cache reload, say), the old function now answers 42501, and the page shows it as "The report was not approved".
- **The comments** still describe a guard that is not yet pasted:
  - `TeacherLessonReportReview.tsx:102-104`;
  - `useLessonReport.ts:301-305`;
  - `lessonReportApproval.ts:15-17, 341-345`.
- **The hook.** `useApproverName` (`useLessonReport.ts:214`) has no caller in `src/`. C10 says so and left it; two suites mock it (`lesson-workspace.test.mjs:1814`, `lesson-report-navigation.test.mjs:47`).

Why it matters: this code exists to reach a function that signed-in accounts can no longer call. It is the one place a reader of the approval path still sees two ways to approve, and the next person to touch it will keep both "to be safe". The owner's rule (families see only what a teacher last chose) is now held by the database; the client should say the same.

Fix:

- In `sendApproval`, call only `approve_lesson_report_if_unchanged`; throw any error as it came.
- Delete `APPROVE_RPC`, `isMissingFunction` and `ApprovalSent.guarded`.
- In `useApproveReport`, the rpc callback names only the guarded function.
- Update `scripts/pgtest/money-write-paths.test.mjs`, which lists both names (`:232, :256-257`; the source writes them out for it, `lessonReportApproval.ts:347`), and the fallback cases in `lesson-report-approval.test.mjs` (`:208-214`, the `isMissingFunction` checks at `:244`).
- Rewrite the three comments to "the guarded function, live since 4 Dec 2026".
- Delete `useApproverName` and its two mocks.

Files: `src/lib/lessonReportApproval.ts`, `src/hooks/useLessonReport.ts`, `src/pages/TeacherLessonReportReview.tsx`, `scripts/pgtest/money-write-paths.test.mjs`, `scripts/pgtest/lesson-report-approval.test.mjs`, `scripts/pgtest/lesson-workspace.test.mjs`, `scripts/pgtest/lesson-report-navigation.test.mjs`.

### [Minor] 2. The section strip's cue is drawn but cannot be seen: at 768 and 390 the fade lands on the gap, and at 390 it dims the current tab instead (the lead's file)

Evidence (pixel columns sampled from the PNGs):

- **768** (`c10-phone-rebuilt-768x1024.png`, y=96-118):
  - "Exam reports" runs x=609-691 at full ink (minimum luminance 77-104 against 77 for the other labels).
  - From x=693 to the strip's end at x≈724 every column is the paper's 242.
  - "Level defence" would start about 24 px after "Exam reports", inside the 40 px fade (`w-10`, `SectionTabs.tsx:95`). So the fade covers the one letter that could have shown, and paints paper over paper.
  - The same in `c10-phone-refused-again-768x1024.png`.
- **390** (`c10-check-failed-rebuilt-390.png`, `c10-stale-approved-390.png`, y=88-112): "Lesson monitor" is whole (x=305-401), its last two letters lightened to 100-140, and nothing after it. Two tabs (Exam reports, Level defence) are hidden without a trace.
- **390 on the pilot** (`c10-monitor-390.png`): the current tab is "Lesson monitor", at the strip's edge.
  - Its brass underline fades from luminance 88 to 155 over x=388-404 (y=117-121).
  - Its last letters fade to 65-98. The cue dims the page the teacher is on, not the pages they cannot see.
- **The cause.** The strip now uses the kit's 24 px gap (`gap-x-6`, `SectionTabs.tsx:61`) with a 40 px paper fade. When the cut falls in a gap, there is nothing under the fade to fade. The code's `more.right` is right (`:31-44`); the drawing cannot show it.

Why it matters: at 768 the sidebar shows "Class notes & reports" as one entry, so this strip is the way to Level defence besides Quick jump. A teacher on a tablet sees four whole tabs and has no reason to swipe. The lead's note says the 768 fade is fixed; on screen it is not. This was R5 Minor 9, then R13 Minor 6.

Fix (pick one; the first is the sturdier):

- **An explicit edge control.** When `more.right` (or `more.left`), draw a 44 x 44 button at that edge on a paper backdrop: `ChevronRight`, `aria-label="More pages in this section"`, `onClick={() => el.scrollBy({ left: el.clientWidth * 0.8, behavior: level === "full" ? "smooth" : "auto" })}`. Keep the fade only as its backdrop. It is visible whatever the cut, and it does not dim the current tab.
- **Or, below `lg`, wrap instead of scroll:** `flex-wrap gap-y-1` on the `ul` (five short labels make two lines at 768 and three at 390). Drop the fades.
- **Either way:**
  - scroll the current tab fully clear of the edge control (`tab.offsetLeft + tab.offsetWidth > el.scrollLeft + el.clientWidth - 44`);
  - capture a teacher page at 768 x 1024 and the pilot at 390, checking that a hidden tab is announced on screen.

File: `src/components/SectionTabs.tsx` (shell, lead-only).

### [Minor] 3. The error page, seen for the first time: top-heavy beside its centred siblings, a button alone on a row, an update in danger red, and words that order the buttons the other way

Evidence:

- **Placement.** `c10-error-1280.png` starts at y=30 with about 350 px empty below. `c10-offline-1280.png` and `c10-loader-1280.png` sit in the middle (y=230-645, y=372-527).
  - The error container is `min-h-[50vh] items-center` (`ErrorBoundary.tsx:134`). Its content (about 520 px) is taller than half a 900 px screen, so it starts at the top padding.
  - In production it fills the viewport: a failed route takes its own Layout with it (the route's boundary wraps the whole route, `App.tsx:135`).
- **A button alone on a row.** At 1280 the three actions need about 488 px in a `max-w-md` (448 px) column with `sm:flex-row sm:flex-wrap` (`:135, :157`). So "Go to my home page" wraps onto a row of its own (`c10-error-1280.png` y=485-548, also `-dark-1280.png`). With Back, Back is the one alone (`c10-error-lark-back-1280.png` y=554-617).
- **The update in danger red.** "The app was updated: this page needs a reload" carries the same red `CircleAlert` disc as a crash (`c10-error-update-390.png` and `-lark-update-390.png`, x=81-129, y=121-169; `ErrorBoundary.tsx:141-143`, not conditional on `chunk`). A deploy is routine, and the fix is one tap.
- **The words order the buttons the other way.** The plain body begins "Try again, or reload the page." (`copy/shell.ts` `error.body`), and the filled, first button is "Reload this page", with Try again second (`c10-error-1280.png` y=275 against y=410-473). C10's own rule for this page ("ONE instruction, under the ONE filled button", `:97`) is kept in the Lark branch and not in the plain one.

Why it matters:

- This is the screen a teacher sees when something has already gone wrong; it should be the calmest in the app.
- The red disc on "The app was updated" says "broken" about a normal deploy.
- The words and the buttons disagree on what to do first.
- The layout differs from the offline screen, which has the same parts.

Fix:

- **Placement:** `min-h-[100dvh]` on the error container (and on the reloading state at `:79`), so it centres like offline. A route boundary renders without the shell, so 50vh buys nothing.
- **The actions in two rows by role:**
  - the filled button with its partner (Reload + Try again, or Try again + Reload) in a first `flex flex-wrap gap-3` row;
  - the ways out (Back, Go to my home page) in a second one.
  - So no button is alone by accident. Or widen to `max-w-lg` (512 px), where three fit.
- **The update case:** when `chunk`, draw the offline screen's neutral disc (`border-hec-line bg-hec-sunken`) with `RefreshCw` in `text-hec-ink-soft`, not `CircleAlert` in danger.
- **The plain body**, to match the filled button: "Reload the page, or try again. You stay on this page. If it keeps happening, go to your home page and open it again from there." Add the Vietnamese draft beside it. `chunk-reload.test.mjs` renders this page per case: add the order there.

Files: `src/components/ErrorBoundary.tsx`, `src/lib/copy/shell.ts`, `scripts/pgtest/chunk-reload.test.mjs`.

### [Minor] 4. Words on the workspace: an instruction to check before approving where nothing needs approving, a footer line stretched by its link, and two carried phrases

Evidence and fix, one line each:

- **"Check every line before approving."** sits under "Nothing here needs approving." on every approved, nothing-new screen (`c10-stale-approved-1280.png` y=598 and y=729; `c10-refused-then-approved-1280.png` the same; `TeacherLessonReportReview.tsx:1356`).
  - **Fix:** say that sentence only when the readiness kind can lead to an approval (not `approved`); otherwise "The AI wrote this from the records."
- **The pilot pointer's two lines are 33 px apart, not about 22.** `c10-record-what-1280x2000.png` "Still only in the lesson monitor: …" sits at y=915 and "…monitor for a class. Open the lesson monitor →" at y=948. The kit's `TextLink` is `inline-flex min-h-hec-target` (`TextLink.tsx:17`), so its 44 px box stretches the second line of the paragraph (`LessonWorkspace.tsx:403-409`).
  - **Fix:** end the paragraph at its full stop and put the `TextLink` on its own line under it (`<p>…</p><TextLink className="mt-1" …>`). Keep the 44 px target.
- **Carried from R13 Minor 9:**
  - "Not approved again: refused" (`lessonWorkspace.ts:1890`), seen in the 768 bar at y=911. Change it to "Approving again was refused", with the preview plan's `waitText` in the same commit;
  - `larkCarryOn`'s verb ("…can carry on: open Record & transcripts > …", `lessonWorkspace.ts:2090`, another session's);
  - `MOTION_SYSTEM.md:89`: add that `html[data-hec-motion="off"] *` sets animation and transition durations to 0.01 ms, and that the button's press stops at Off.

Files: `src/pages/TeacherLessonReportReview.tsx`, `src/components/lessonWorkspace/LessonWorkspace.tsx`, `src/lib/lessonWorkspace.ts`, `docs/project-aurelia/MOTION_SYSTEM.md`.

### [Minor] 5. After a stop, the dialog closes and the strip takes focus, but for up to 4 s it does not say why

Evidence (code; the captures are taken after the page has settled):

- **What happens on a stop.** `stopForApproval` sets `stopping` and starts the name read (`TeacherLessonReportReview.tsx:564-566`).
- **When the dialog has gone,** it brings the strip into view with focus at once (`:568-569`). It sets `stoppedForApproval` and clears `stopping` only when the name read settles (`:570-573`).
- **The wait.** Until then the notice is withheld (`:464`). The read is a network call, rarely cached for a new approver (`useLessonReport.ts:239-256`, capped at 4 s).
- **What the teacher sees.** Their press closed the dialog and moved the page. The strip in focus says "Changed: approving replaces the approved report" with Approve again, and nothing about another approval or "Nothing was sent.". A screen reader reads the strip at focus without the notice, then the live region speaks it.
- **Before C10** the notice appeared at once (generic words, then the name). C10 fixed R13 Minor 4's double announcement by moving the wait after the close.

Why it matters: on a slow school connection the teacher's Approve appears to do nothing and then change the page, the moment R11 Major 1's stop was built to make honest. It is brief and rare (a co-teacher approving while the dialog is open), so it is Minor.

Fix:

- Do the wait INSIDE the dialog, which is still busy ("Approving…"). In `confirmApprove`, before `stopForApproval`, `await readApproverName(latest?.approved_by)` (the same 4 s cap). Do the same on the PT409 path after the re-read (`:613-620`).
- Then `stopForApproval` closes the dialog with the name already known. `afterDialogClosed` shows the strip, its notice and "Nothing was sent." in one change, and `stopping` is no longer needed.
- Add a rendered case: with a 1 s name read, the strip has no focus before its notice holds the name and "Nothing was sent.".

File: `src/pages/TeacherLessonReportReview.tsx`.

### Process notes (not scored)

- **Two captures did not show their state:**
  - `c10-record-what-1280x2000.png` (What was recorded folded; the plan needs to press Show);
  - `c10-stale-db-refused-1280.png`, byte-identical to `c10-stale-stopped-1280.png`, so it proves nothing beyond it. A useful variant would show something only the database path can, for example "Details" carrying the PT409 message.
- **Tests that read the source:**
  - C10 adds more regular-expression checks of the page's text: "the stop's source shape (`stopping`, `learnMeanwhile`)", "the pilot row's `items-start`", "the list's `icon: PenLine`".
  - The rendered cases (the notice set once with a 150 ms name read, the region atomic, the error page per branch in jsdom) are the ones that prove behaviour. Prefer those, as R13 said.
- **Captures for next round:**
  - Voices at 390 (failed, and with Refresh on the title's line), still owed since R12;
  - a teacher page at 768 x 1024 and the pilot at 390 showing the strip's cue (Minor 2);
  - the error page at 1280 after Minor 3;
  - What was recorded unfolded;
  - sign-in and claim at 390 and 1280 (last seen R12).

## 5. What would raise each score to its bar

### Lesson workspace: 96.4 (at its bar)

Keep it there:

- **Minor 2** (the lead's `SectionTabs`) returns Responsive to 5 (+1.6), with a 768 capture that shows the cue. B8 also costs Responsive; decide it (KNOWN_ISSUES).
- **Minors 4 and 5 protect Craft's 5.** If they stay, I would not give 5 again.
- **Beyond the bar:**
  - **Consistency (4 → 5):** `DetailsDisclosure` into the kit; `voiceGroupsFrame.ts` gone; one way of saying "replaces".
  - **Performance (4 → 5):** edits without a whole-draft `structuredClone`.
- **Not scored, but it keeps the lead's answer "no" obvious to the next reader:** Minor 1.

### Lesson reports list and pilot: 96.0 (at its bar)

Keep it. The strip's cue on the pilot at 390 (Minor 2) is the shell's.

### Voices: 96.0 (at its bar)

Keep it. Capture it: it has not been seen since R13, and failed at 390 never.

### Sign-in, reset, claim: 92.6 (at its bar)

Keep it there with the mark as one inline vector (Craft and Consistency, +5.0 together). That needs the vector artwork; ask the owner for it rather than carrying the item again. Recapture sign-in and claim. Performance stays at 4 until A41's gates are met.

### System screens and feedback: 94.0 (at its bar)

Keep it there with Minor 3: placement, rows by role, a neutral update, the body's order. That returns Consistency to 5 (+1.0) and keeps Craft at 4 until the mark is a vector.

## 6. Genuinely good: keep it

- **The approval path is closed at both ends and C10 did not loosen it.** The page reads, compares and sends that read. The database compares again under a lock and refuses with PT409. Signed-in accounts can no longer call the unguarded function.
- **The notice is said once, whole, with who.** `aria-atomic`, the name settled before the sentence appears, and the time left out only where the strip already says it (`meanwhileNotice` checks the strip's own title and sub-line, not a guess).
- **A failed check now names what it doubts:** "approved again since 3 Dec 2026, 21:00", beside a header chip that agrees.
- **One short bar line at every height:** no media query left to depend on a browser's toolbar.
- **One talk-time sentence from one function**, used in all three places, and one playhead sentence.
- **The error page's Lark branch:** Try again filled, a Reload that says what it costs, no "press Back", Back only where there is one. It is rendered per branch in jsdom (`chunk-reload.test.mjs`). The words are true: the Lark queue is not stopped when the boundary unmounts its Boot.
- **The loader:** paper at once, words only after a delay, one still brass rule, nothing that spins. Offline: Try again never leaves the address while offline.
- **The suite fails instead of skipping** without the guard's migrations.
- **The section strip in the page's measured column:** `c10-list-1280.png` has the strip's hairline at x=332 and the description at x=336. It no longer starts 48 px to the left.

## 7. What I could not judge

- **The live region with a real screen reader** (R13 Minor 4's fix, new Minor 5): from code only.
- **The live database:** I took the lead's word that `20261202160000` is live; I made no call to production.
- **Which check stopped `c10-stale-db-refused-1280.png`:** byte-identical to the dialog's own stop.
- **Voices, sign-in, claim and the feedback form:** not recaptured this round.
- **A real iPhone:** the bar's 740 px question is gone (Minor 5 of R13 fixed), but the tools tab (B8) and the strip at 390 were judged from the emulator.
- **Not run:** suites, type-check, lint, performance figures (read-only brief). The assertions were read, not executed.
- **Not fetched:** the deployed bundle.
- **Motion:** from code only.
