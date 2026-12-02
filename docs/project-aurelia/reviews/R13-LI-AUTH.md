# R13-LI-AUTH: Lesson Intelligence, Voices, sign-in and system screens, round 13 (after corrective round C9 and the lead's R12 fixes)

Reviewer: independent and read-only. I built none of this and wrote none of the earlier reviews. I read the code at HEAD `49a3cd82` (main) in the `aurelia-cont` worktree. The candidate is `d8889138`, deployed at https://2aff4651.happy-class-mate.pages.dev. In scope:

- **C9-LI**, merged as `d6fffa33` (`aurelia/c9-li`). Its account is `status/C9-LI.md`; I checked each claim against the code and the R13 captures.
- **The lead's work in my areas** (all in `ac9a0740..d8889138`):
  - `2e403f86` `csp-headers.test.mjs` (all four CSP hashes);
  - `5880ebc6` `PageHeader actionsPlacement="title"` (Voices' Refresh);
  - `38d8958c` the menu's reveal showing the group heading whole;
  - `113d0d84` `MOTION_SYSTEM.md` (sign-in's fade row, the Web Animations exception in §6, Off in CSS);
  - `a374c20b` and `0a9d5ada` the app's Off in `src/index.css`, and the kit button's press;
  - `bffc5361` the kit's `TextLink` arrow as an icon;
  - `f65b7386` toasts at the `tab` token;
  - `ac9a0740` the follow-up migration `20261202160000_lesson_report_approval_closes_the_old_door.sql` (written and tested, NOT pasted).
- **Other sessions' work that lands on my screens:**
  - `ebfe6b3a`, the Lark "Stopped" step's three R12 Minor 11 fixes;
  - `b23cf08b`, Lark imports that outlive their page, which changed the error page (`ErrorBoundary.tsx`);
  - `19d89a87` (lead, for R10-TEACHER), the section strip moved into the page's column.

**Motion was judged from the code, not seen.** Under the read-only brief I ran no suite, type-check, build or preview, and made no request to the deployed site.

### What the captures show and do not show

I measured and hashed all 24 R13 LI captures and looked at every one I rely on. No two are byte-identical (md5). Sizes: 1280 x 900; 520 x 864 (a 390 x 844 phone frame, screen x=65-455); 520 x 687 (a 375 x 667 phone frame, screen x=73-448); 768 x 1024 (the true size at last, after two rounds of 768 x 900).

**All 24 lines of `C9-LI.md`'s shoot list were delivered.** For the first time in this area, nothing promised is missing.

**The refused fold worked, at the sixth attempt.** `c9-refused-approve-1280.png` goes from the strip (y=503-618, Try again and See why) straight to Approve and share (heading y=727) and its error: "The report was not approved / Nothing was sent to families, and your edits are kept…", with Details at y=890. Not "Built from", not "The lesson".

- At 390 (`c9-refused-approve-390.png`) the fold also held, but Approve and share's error is still not visible. The section's top hairline is at y=717 and the sticky bar starts at y=723, so the bar covers the section. That is the page's geometry, not a failed fold: "See why" scrolls the section above the bar. The error at 390 is judged from code.

**Seen for the first time:**

- **The stale states at 390:**
  - replace (`c9-stale-replace-390.png`);
  - approved (`c9-stale-approved-390.png`);
  - check failed (`c9-stale-check-failed-390.png`);
  - stopped (`c9-stale-stopped-390.png`).
- **The dialog closing on a stop**, at 1280 and 390, and the database's refusal (`c9-stale-stopped-*.png`, `c9-stale-db-refused-1280.png`).
- **A refusal ended by a newer approval** (`c9-refused-then-approved-1280.png`).
- **The 375 x 667 bars:** rebuilt, refused again, refused.
- **The 768 x 1024 bars:** approved, rebuilt, refused, fix.
- **At 1280:** the list, the pilot and Voices.
- **Dark mode:** the stale-approved workspace and Voices.

**Still not on screen:**

- **`c9-stale-db-refused-1280.png` is, by design, the same picture as `c9-stale-stopped-1280.png`.** Only the time differs (12:09 / 12:07). It shows the outcome, not which check stopped the approval. The database path rests on the suites (`lesson-workspace.test.mjs:1933-1934`, rendered with PT409).
- **No capture shows:**
  - an approved report whose check before Approve failed (my Minor 3);
  - the error page's new Lark branch (Minor 8);
  - Voices failed at 390 (promised in R12).
- **Sign-in, reset, claim, feedback and the loader / offline / error screens** were not recaptured. Sign-in's latest frame is `r12/auth/signin-390.png`; R9's and R8's judgments of the rest stand.

## 1. Verdict

- Lesson workspace (`/teacher/lesson-report/:id`): **92.4/100 - NEEDS REFINEMENT** (R12 86.4, bar 95)
- Lesson reports list and the lesson monitor's pilot reader: **92.0/100 - PASS** (R12 93.4, bar 90)
- Voice recognition administration (`/admin?tab=voices`): **96.0/100 - PASS** (R12 92.0, bar 95)
- Sign-in, reset, claim (and the bare address): **92.6/100 - PASS** (R12 92.6, bar 92)
- System screens and the public feedback form: **90.4/100 - NEEDS REFINEMENT** (R12 90.4, bar 92)

**The lead's question: can any path still approve over an approval the page did not just read?**

- **From the page: no.** The code says so and seven captures show it.
  - `onApprove` reads the approval before any dialog and decides the dialog from that answer (`TeacherLessonReportReview.tsx:474-515`).
  - The dialog's own button reads once more and compares instants (`sameMoment`, `:541-552`).
  - It then sends exactly that read's `approved_at` to `approve_lesson_report_if_unchanged` (`:562`; `lessonReportApproval.ts:348`). The guard is live, so the database compares it under an advisory lock and refuses with 40001.
  - When the approval has moved, nothing is sent and the dialog closes (`stopForApproval`, `:525-533`). Seen: `c9-stale-stopped-1280.png` and `c9-stale-db-refused-1280.png`, where the strip names who and says "Nothing was sent.".
  - With the guard live, its answer carries `approved_at`. So R12's narrow `nextIsOwn` misattribution (two failed reads in a row) no longer arises: `mine` is always known (`:586-592`).
- **From anything else: yes, until `20261202160000` is pasted, and only through the unguarded function.**
  - `approve_lesson_report` is still granted to every signed-in account; the revoke is in the unpasted file (`:64-67`). A tab still running a bundle from before checkpoint 11 calls it directly. So does a hand-made PostgREST call.
  - **New:** while that door is open, it can also defeat the guard by a race. The old function takes no advisory lock. If an old-door approval B commits after the guard has read `v_held = A` (matching), the guard's own `approve_lesson_report` then overwrites B. That replaces an approval the guarded page never read.
  - I found no other writer:
    - no edge function, MCP tool or chat action calls either function;
    - `lesson_reports` is SELECT-only for `authenticated` (`20261121130000_lesson_reports.sql:250-256`).
  - **After the paste, no signed-in path is left.** `service_role` keeps the old function, and nothing that runs as the service role calls it.
- **Rating:** Minor 1, as in R12. The page is closed; the database half is written and tested, with a one-step end: the owner's paste.

**What C9 did, and it is real:**

- **R12 Minors 2, 3, 4, 5, 6 and 8 are fixed, and each is seen in a capture.**
  - The dialog closes on a stop.
  - The header chip reads "Approval for families: could not be checked".
  - There is one "See why".
  - The rebuilt title is "Rebuilt: approving replaces the approved report", with one loss sentence.
  - Approve again is on the first screen of a 375 x 667 phone.
  - A refusal no longer outlives a newer approval.
- **Minor 7 is fixed in code:** a polite live region.
- **Minor 9 is mostly fixed and Minor 10's date is fixed in code.**
- **The lead closed:**
  - R11/R12 Minor 7 (the CSP suite);
  - Voices' two craft items (Refresh on the title's line, the group heading whole);
  - the two carried motion items (the press compression and the shell's colour transition now stop at the app's Off);
  - §6 of `MOTION_SYSTEM.md`;
  - the two arrow forms on the pilot.
- **Another session closed R12 Minor 11** (`ebfe6b3a`).

**What keeps two scores under their bars:**

1. **Workspace craft:**
   - every stale state says the same approval time three times on one screen (Minor 2);
   - on a tablet the bar repeats the strip's loss sentence (Minor 5);
   - the talk-time and playhead sentences, carried since R5.
2. **Workspace responsive:** at 768 the section strip now hides "Level defence" entirely, with no fade (Minor 6, the shell's).
3. **The workspace's narrower residue, all Minor:**
   - an approved report whose check failed says "Could not check whether this report was approved" beside "Approved 1 Dec 2026, 21:00" (Minor 3);
   - the approver's name arrives after the notice, and the live region can speak fragments (Minor 4).
4. **System screens:** the error page's new Lark branch tells the teacher to wait while its filled primary says Reload, and its "Press Back" may have no Back (Minor 8). The loader, offline and error screens are still not captured.

## 2. Scoring

### Lesson workspace (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Good:**<br>- The approved bar is the state only, "Approved for families" (`c9-stale-approved-390.png` y=821; `c9-phone-approved-768x1024.png` y=1001).<br>- Rebuild and "Download what families see" share one row on a phone (`c9-phone-rebuilt-375x667.png` y=357-400).<br>- The dialog's family line is one sentence (`FAMILY_PARTS`).<br>- The stale strip leads with who and when, then "Nothing was sent." (`c9-stale-stopped-1280.png` y=582).<br>**Against:**<br>- The same approval time three times on one screen in every stale state (Minor 2).<br>- The loss sentence twice on a 768 screen (Minor 5).<br>- The talk-time sentence worded two ways and the playhead's two sentences, carried since R5 (C9 says so). |
| Information hierarchy and usability | 15 | 5 | 15.0 | R12's whole plan for this row is done and seen:<br>- the dialog no longer leaves a dead primary after "approved somewhere else";<br>- the chip follows the check (`c9-stale-check-failed-1280.png` y=373);<br>- one "See why" (`c9-phone-refused-390.png`, `-375x667.png`, `-768x1024.png`);<br>- the rebuilt title says what approving does (`c9-phone-rebuilt-768x1024.png` y=548);<br>- one download name.<br>**Residue:** Minor 3, a narrower mirror of R12 Minor 3, from code. |
| Animation and interaction (code) | 15 | 5 | 15.0 | R12's two carried items are closed by the lead:<br>- the kit button's press no longer scales at the app's Off (`button.tsx:50`, `[[data-hec-motion=off]_&]:active:scale-100`);<br>- `html[data-hec-motion="off"] *` sets animation and transition durations to 0.01 ms (`index.css:2218-2224`). It is not 0, so `transitionend` and `animationend` still fire.<br>Also: the strip's lines and the bar's replace line stay `AT_ONCE`; `showStrip` is smooth only at "full" (`TeacherLessonReportReview.tsx:672-679`); the stop waits for the dialog to leave before moving focus (`afterDialogClosed`, `:154-162`, capped at about a second). |
| Functional completeness | 15 | 5 | 15.0 | The stop closes the dialog and still says who and when.<br>A refusal is tied to the approval it was refused against (`refusedFor`, `:303`; seen in `c9-refused-then-approved-1280.png`: green, no Try again, no error).<br>PT409 is read as the same refusal (`lessonReportApproval.ts:328-333`).<br>Residue (Minor 1): the database half is not pasted, and the suite's sections G and G2 still skip in silence. |
| Navigation and discoverability | 10 | 5 | 10.0 | - "See why" lands on Approve and share.<br>- The strip takes focus when the pressed Approve disappears or the dialog closes (the ring in `c9-stale-approved-390.png` y=498-748 and `c9-stale-stopped-1280.png` y=500-680).<br>- Back is unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | **Good, seen:**<br>- 375 x 667: rebuilt (Approve again y=611-655), refused again (Try again y=611-655), refused.<br>- 768 x 1024: all four bars pin with the full sentence.<br>- 390: refused.<br>**Against:**<br>- At 768 the section strip ends at "Exam reports" (x=629-709), with no trace of "Level defence" and no fade (Minor 6, the shell's; worse than R12's "Leve").<br>- The tools tab over the column's last 12 px (KNOWN_ISSUES B8).<br>- No real iPhone (see §7 on the 740 px query). |
| Accessibility | 7 | 5 | 7.0 | - Focus opens on "Not yet" in the replace dialog (`c9-stale-replace-390.png` y=636-680).<br>- The strip takes focus after a stop.<br>- The notice is now in a polite live region at every width (`ReportReadiness.tsx:193`).<br>Minor 4 (from code): the region has no `aria-atomic`, and the name changes the sentence after it is first said. |
| Performance | 5 | 4 | 4.0 | - A `structuredClone` of the whole draft per keystroke (`TeacherLessonReportReview.tsx:392`).<br>- The PGRST202 probe no longer costs a second call, since the guard is live. |
| Design consistency | 5 | 4 | 4.0 | Still open:<br>- `DetailsDisclosure` outside the kit;<br>- `voiceGroupsFrame.ts`;<br>- the talk-time sentence from two places;<br>- "replace" is said five ways ("Approving again replaces what families see now.", "Approving again replaces it.", "Approving replaces that version.", "This replaces the report families see now, approved on …", "Replace what families see"). |
| **Total** | | | **92.4** | |

### Lesson reports list and pilot reader (bar 90)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | **Seen at 1280 at last** (`c9-list-1280.png`, `c9-monitor-1280.png`).<br>**Against (Minor 7):**<br>- "Draft ready to review" wears the brass tone's default Award rosette (x=353-521, y=697-725). It is in R12's `list-390.png` too, so it is not a regression; it was missed.<br>- The pilot's "Read it here" sits on the title's line in a linked row (y=533) but between the two lines of an unlinked one (y=653 against the title's y=641). |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged and right: the privacy sentence first; "took you 6 min to read"; "Not linked to a lesson: opens here, with everything it supports". |
| Animation and interaction (code) | 15 | 4 | 12.0 | VoiceGroups' saving mark is still a `Loader2 animate-spin` (`VoiceGroups.tsx:157`, another session's). At Off it is now a still icon, through CSS. |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10.0 | Each row says which page it opens. |
| Responsive behaviour | 8 | 5 | 8.0 | R12 Minor 10's date is kept whole: `<span className="whitespace-nowrap">{day}</span>` (`TeacherLessonReports.tsx:164`). From code; 390 was not recaptured. |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 5 | 5.0 | **One arrow form, seen:** "All lesson reports" (kit `TextLink arrow`, now `ArrowRight`, `TextLink.tsx:30`) and "Open lesson report" are the same icon (`c9-monitor-1280.png` y=293, y=577). |
| **Total** | | | **92.0** | |

### Voice recognition administration (bar 95)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20.0 | **Both R12 items are fixed, seen:**<br>- Refresh is on the title's line at the right (`c9-voices-1280.png` x=1119-1216, y=172-216, title y=190; `PageHeader` `actionsPlacement="title"`, `VoiceObservatory.tsx:95`);<br>- the sidebar's "CLASSES & LESSONS" is whole under the brand block (y=99; `Layout.tsx` reveal, `38d8958c`).<br>Dark holds (`c9-voices-dark-1280.png`). |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12.0 | Correct and restrained (the kit's `Disclosure`, Off now reaching CSS); nothing beyond the kit. |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8.0 | R12's 390 judgment stands. The title row wraps by design (`flex-wrap justify-between`). Not recaptured at 390. |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | Unchanged. |
| Design consistency | 5 | 5 | 5.0 | One disclosure, one retry, the kit's header. |
| **Total** | | | **96.0** | |

### Sign-in, reset, claim and the bare address (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | Not recaptured. Carried:<br>- the pale mark (`r12/auth/signin-390.png` x=82-125, y=25-63);<br>- the reset page's text arrow (`ResetPassword.tsx:250`). |
| Information hierarchy and usability | 15 | 5 | 15.0 | Unchanged. |
| Animation and interaction (code) | 15 | 5 | 15.0 | - The form fade is Web Animations, opacity only, never on first paint or at Off (`Auth.tsx:276-284`). Off includes the OS request (`fx/motion.ts:78-81`).<br>- It now has its row (`MOTION_SYSTEM.md:81`) and its exception in §6 (`:98`).<br>- The press and the shell's colour transition stop at Off. |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8.0 | Seen at 390 (R12 frame). |
| Accessibility | 7 | 4 | 5.6 | R9's reason stands; not re-examined. |
| Performance | 5 | 4 | 4.0 | The A41 gates are still missed. |
| Design consistency | 5 | 4 | 4.0 | **R11/R12 Minor 7 is closed:** `csp-headers.test.mjs` recomputes all four hashes (theme boot as LF and as CRLF, the preload, the PDF logo's `onerror`), fails on an unused hash, on `'unsafe-inline'`, and on a line over 2,000 characters. It is registered in `run.mjs:227`.<br>**Against:**<br>- The round shell mark.<br>- `ResetPassword.tsx:250` is now the last decorative text-glyph arrow in the app, though `bffc5361` is titled "One arrow form app-wide" (Minor 9). |
| **Total** | | | **92.6** | |

### System screens and the public feedback form (bar 92)

| Category | Wt | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16.0 | The pale mark. Not recaptured. |
| Information hierarchy and usability | 15 | 4 | 12.0 | **New (Minor 8, another session's change to a system screen):** while a Lark import runs, the error page tells the teacher to "Press Back and reload once it has finished", under a filled primary "Reload". Back may not be there, and nothing on the page says when the upload has finished (`ErrorBoundary.tsx:94, 114-150`; `copy/shell.ts:56`). |
| Animation and interaction (code) | 15 | 5 | 15.0 | **Raised:**<br>- toasts arrive on the `tab` token (`index.css:2228`). Sonner 1.7.4 styles toasts with `:where([data-sonner-toast])`, zero specificity, so the house rule wins whatever the order; I checked its `dist`;<br>- at Off every CSS entrance (dialog, toast, page) and transition is 0.01 ms;<br>- the reloading screen has no spinner. |
| Functional completeness | 15 | 5 | 15.0 | Unchanged. A stale chunk no longer reloads by itself while a Lark import runs (`chunkReload.ts`, `reloadBlocked`). |
| Navigation and discoverability | 10 | 5 | 10.0 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | The loader, offline and error screens are unseen at 390, for the fifth round. |
| Accessibility | 7 | 5 | 7.0 | Unchanged. |
| Performance | 5 | 4 | 4.0 | The 60 KB mark. |
| Design consistency | 5 | 5 | 5.0 | Unchanged. |
| **Total** | | | **90.4** | |

## 3. R12 findings: status

| R12 finding | State in R13 | Evidence |
|---|---|---|
| Minor 1: the database guard opt-in and not live; the old approval open to every signed-in account; 40001 answers HTTP 500; the suite can skip itself | **Partly fixed: the guard is live; the follow-up is written and tested, not pasted** | Live: `approve_lesson_report_if_unchanged` (40001), per the lead.<br>Written: `20261202160000_lesson_report_approval_closes_the_old_door.sql`, which raises PT409 (`:46, 50`) and revokes the old function from `authenticated`, `PUBLIC` and `anon` (`:64-67`). The paste file is `docs/sql/PASTE-2026-12-02b-…sql`; I checked it is the migration plus a header.<br>The page reads both codes by the message (`lessonReportApproval.ts:328-333`, with cases for PT409 with and without the words, `lesson-report-approval.test.mjs:225-247`).<br>**Not fixed:**<br>- the old door is open until the paste (Minor 1 below, with a new race);<br>- the suite still runs G and G2 under `if (GUARD_MIG)` and `if (GUARD_MIG && CLOSE_MIG)` (`lesson-reports.test.mjs:441, 486`), so a renamed file skips them in silence;<br>- the PGRST202 fallback is still in `sendApproval` (`:350-353`). It is harmless now, and after the revoke it would answer "permission denied". |
| Minor 2: after "approved somewhere else", the dialog kept its first-time title and a live primary that could only fail | **Fixed, seen** | `stopForApproval` resolves the dialog's handler, so the shared dialog closes as on success. Once it has left the page, the strip is brought into view with focus (`TeacherLessonReportReview.tsx:525-533, 546-551, 565-579`). Seen: `c9-stale-stopped-1280.png` (no dialog; the strip ring y=500-680; "…approved this report on 2 Dec 2026, 12:07. Nothing was sent." y=582), `c9-stale-stopped-390.png`, `c9-stale-db-refused-1280.png`.<br>Residue, rare: if the approval disappeared altogether while the dialog was open, the dialog stays with its live primary (`approvalGoneInDialog`, `:549`). Nothing in the schema removes an approval (I found no delete or null of `lesson_reports.approved_at`), so I do not raise it. |
| Minor 3: the header chip said "not yet" beside "Could not check" | **Fixed for the unapproved case, seen; a mirror case remains (new Minor 3)** | `lifecycleChip` (`lessonWorkspace.ts:473-482`) with `approvalUnchecked` (`TeacherLessonReportReview.tsx:432, 1206`). Seen: `c9-stale-check-failed-1280.png` y=373 and `-390.png` y=318, "Approval for families: could not be checked". |
| Minor 4: "See why" twice on the refused phone screen | **Fixed, seen** | The strip's refused action is `hidden … lg:flex` (`:694-697`). One "See why", in the bar: `c9-phone-refused-390.png` y=758, `-375x667.png` y=581, `-768x1024.png` y=938. |
| Minor 5: the rebuilt title invited the loss; one loss worded four ways | **Fixed, seen** | "Rebuilt: approving replaces the approved report" (`lessonWorkspace.ts:1814`; `c9-phone-rebuilt-768x1024.png` y=548). `LOSS_WORDS` (`:1678`) is the one sentence in the strip, the bar, Approve and share, the dialog and the approved note. A suite case holds that every line about corrections is it (`lesson-workspace.test.mjs:1472-1479`). Seen in `c9-stale-replace-390.png` y=322-349 and `c9-stale-stopped-1280.png` y=650. |
| Minor 6: on a 375 x 667 phone the rebuilt bar could not pin | **Fixed, seen** | `!mt-0` on the bar (`ReportReadiness.tsx:262`); `REPLACE_SHORT` under 740 px tall (`:275-276`); no leading icons on the header's two buttons below `sm` (`TeacherLessonReportReview.tsx:1229, 1236`). Seen: `c9-phone-rebuilt-375x667.png` (Approve again y=611-655 of 667), `c9-phone-refused-again-375x667.png` (Try again y=611-655).<br>C9's sentence "the full sentence stays in the strip on the same screen" is not true at 375 x 667: the strip's sentence is under the bar (`c9-phone-rebuilt-375x667.png`, only "Rebuilt: approving replaces the" shows, y=530). The dialog still says it before anything is sent, so nothing is lost (see Minor 5). |
| Minor 7: a background approval was silent on a desktop | **Fixed in code; one flaw (new Minor 4)** | A polite region always in the strip, holding only the notice (`ReportReadiness.tsx:193-201`). Not verifiable from a screenshot. |
| Minor 8: a refusal kept Approve alive over a newer approval | **Fixed, seen** | `approveFailure` keeps `approvedAt`; `refusedFor` (`:302-303`) feeds the strip, the bar, the section's error, the dialog's label and `onApprove` (`:494`). Seen: `c9-refused-then-approved-1280.png`: green "Approved for families on 2 Dec 2026, 12:09", who and when, no Try again, no error. |
| Minor 9: words and small craft | **Mostly fixed** | **Fixed:**<br>- the dialog's family line (`FAMILY_PARTS`);<br>- the stopped upload is "Done" with "…reached the server before the recorder was stopped; nothing more is uploaded." (`lessonWorkspace.ts:184, 344-345`; not recaptured);<br>- "may include corrections" is gone with the second wording (`:1806`);<br>- one download name (`TeacherLessonReportReview.tsx:1091, 1237`);<br>- the approved bar has no date;<br>- the stale comment.<br>**Not fixed:** the talk-time sentence (`lessonMonitor.ts` `WORDING.talkRange` against `LessonRecord.tsx`) and the playhead sentence (`SpeakerStrip.tsx`), carried since R5. |
| Minor 10: the pilot row's date broke; two arrow forms | **Fixed** | The date: `whitespace-nowrap` (`TeacherLessonReports.tsx:164`), code only. The arrows: the kit's `TextLink` draws `ArrowRight` (`TextLink.tsx:30`, lead), seen in `c9-monitor-1280.png`. |
| Minor 11 (another session's): the Lark "Stopped" step | **Fixed in code** (`ebfe6b3a`) | - `refetchInterval: 60_000` while an import is unfinished (`useLessonWorkspace.ts:139`).<br>- `hanoiDateTime` replaces `hanoiTimeOnDay`.<br>- "sign in as the person who started it" is gone. The new sentence lost its verb (Minor 9). |
| Process: the refused fold, 768 x 1024, dark, the stale states at 390, the list / pilot / Voices at 1280 | **Delivered, all** | "What the captures show" above. Approve and share's error at 390 is under the bar by geometry, not by a failed fold. |
| R11 Minor 7 (lead): only one of four CSP hashes tested | **Fixed** | `csp-headers.test.mjs`; `public/_headers:11-12` names it. |
| R11 Minor 6 residue (lead): `MOTION_SYSTEM.md` §6; no row for Auth's fade | **Fixed** | `:81`, `:98`. The new paragraph on Off in CSS lags one commit (Minor 9). |
| Press compression and the shell's `*` transition keyed to the OS | **Fixed (lead)** | `button.tsx:50`; `index.css:2218-2224`. |
| Voices: Refresh under the description; the sidebar label clipped | **Fixed, seen** | `c9-voices-1280.png`. |
| R9 Minor 8: the reset arrow | **Not fixed** | `ResetPassword.tsx:250`, the text glyph "→" (Minor 9). |
| R5 Minor 9: the shell strip's hard cut | **Not fixed, and worse at 768** | New Minor 6. |
| R5 Minor 13 / 14: the paper mark; the round mark | **Not fixed** | Every 1280 capture, top-left; `signin-390.png` x=82-125. |
| `DetailsDisclosure` outside the kit; `voiceGroupsFrame.ts`; VoiceGroups' saving mark | **Not fixed (lead / other owners)** | Unchanged. |
| R12 process note: the tools tab over the column's last 12 px | **Recorded by the lead as KNOWN_ISSUES B8, open** | Still there: `c9-stale-approved-390.png` x=411-455, y=725-780, over the focused strip's ring and border; `c9-stale-check-failed-390.png` y=703-758, over "Staff only". |

## 4. New findings, most severe first

No Blocker. No Major. The page cannot approve over an approval it did not just read. What is left of R11 Major 1 is the old database door, which closes with one paste (Minor 1).

### [Minor] 1. Until `20261202160000` is pasted, the unguarded approval stays open, and it can race the guard

Evidence (code; the follow-up is not live, so none of this was run live):

- **The door.** `approve_lesson_report` keeps EXECUTE for `authenticated` until the paste (`20261202160000_…sql:64-67`). Two callers still reach it: a lesson report tab running a bundle from before checkpoint 11 (the app has no update prompt), and any hand-made PostgREST call.
- **The race (new).**
  - The guard takes `pg_advisory_xact_lock` and reads `approved_at` (`:40-43`). It then calls `approve_lesson_report` (`:53`).
  - The old function takes no such lock. So an old-door approval B that commits after the guard's read and before its write is overwritten by the guarded call.
  - The guarded page never read B, and nothing refuses. This is narrow, but it is exactly the lead's question, and it lasts only as long as the door is open.
- **The suite still skips in silence.** Sections G and G2 run under `if (GUARD_MIG)` and `if (GUARD_MIG && CLOSE_MIG)` (`scripts/pgtest/lesson-reports.test.mjs:441, 486`). A renamed migration turns 25 checks into nothing (R12 asked for a failure).
- **The fallback.** `sendApproval` still falls back to the old function on PGRST202 (`src/lib/lessonReportApproval.ts:350-353`). It is dead while the guard is live, and after the revoke it would answer "permission denied". It is harmless, but it is now dead code that names the old door.

Why it matters: the owner's rule is that families see only what a teacher approved, and the version they see is the one a teacher last chose. An old tab can still replace a colleague's corrected report with a raw AI draft, and while it can, it can also defeat the guard.

Fix:

- **Owner:** paste `docs/sql/PASTE-2026-12-02b-lesson-report-approval-closes-the-old-door.sql`. Then check from PostgREST with a teacher's token that `rpc/approve_lesson_report` answers 401/403 and that a stale guarded call answers 409.
- **Then, in one change:**
  - drop the PGRST202 fallback from `sendApproval` and its two cases;
  - make the suite fail rather than skip: `if (!GUARD_MIG || !CLOSE_MIG) { fail("G: migrations 20261202130000 / 20261202160000 not found") }`.

Files: `src/lib/lessonReportApproval.ts`, `scripts/pgtest/lesson-reports.test.mjs`, `scripts/pgtest/lesson-report-approval.test.mjs`.

### [Minor] 2. Every stale state says the same approval time three times on one screen

Evidence:

- `c9-stale-approved-390.png`:
  - the chip "Approved 2 Dec 2026, 12:04" (y=318);
  - the strip's title "Approved for families on 2 Dec 2026, 12:04" (y=531-556);
  - the notice "While this page was open, Thầy Phạm Văn Sơn approved this report on 2 Dec 2026, 12:04." (y=588-631).
- `c9-stale-stopped-1280.png`:
  - the chip (y=373);
  - the notice "…on 2 Dec 2026, 12:07. Nothing was sent." (y=582);
  - the sub-line "Families see the version approved on 2 Dec 2026, 12:07." (y=650).
- The same in `c9-refused-then-approved-1280.png` (y=373, 533, 565), `c9-stale-db-refused-1280.png` and the dark frame.
- The cause: the notice is `approvedMeanwhileWords` with the time (`lessonWorkspace.ts:1591-1598`, used at `TeacherLessonReportReview.tsx:347-351`), and the title and sub-line already carry it (`lessonWorkspace.ts:1765, 1796`).

Why it matters: R12 Minor 9 removed the third date from the approved bar for this reason. Here the date appears twice inside one 130 px strip. What a teacher needs from the notice is WHO, and the repetition buries it.

Fix:

- In the strip, say the notice without the time when the strip's own title or sub-line already holds that instant: `approvedMeanwhileWords({ ...words, at: null })` when `sameMoment(meanwhile.at, approvedAtNow)`. That gives "While this page was open, Thầy Phạm Văn Sơn approved this report. Nothing was sent."
- The dialog keeps the time: it is that dialog's first fact.
- Update the cases that read the notice (`lesson-workspace.test.mjs` around 1912 and 2005).

Files: `src/pages/TeacherLessonReportReview.tsx`, `src/lib/lessonWorkspace.ts`.

### [Minor] 3. With an approval on record, a failed check says "Could not check whether this report was approved" beside "Approved 1 Dec 2026, 21:00"

Evidence (code; no capture shows it):

- **Where `checkFailed` comes in.**
  - For a teacher, `reportReadiness` returns "approved" first only when nothing is new (`lessonWorkspace.ts:1825`).
  - Then it puts `approvalUnknown` (which includes `checkFailed`) BEFORE the rebuilt and edited states (`:1846`, against `:1861-1862`).
- **So a REBUILT or EDITED approved report** whose Approve-again check fails reads, in danger red, "Could not check whether this report was approved" (`:1782`). Approve and share says "Approve waits until it can check whether this report was approved." (`TeacherLessonReportReview.tsx:1074`).
- **Meanwhile the header shows "Approved 1 Dec 2026, 21:00"** (`:1207-1211`), and `lifecycleChip` rightly keeps an approval it read (`lessonWorkspace.ts:478`).
- This is reachable whenever a teacher presses Approve again on a flaky connection.

Why it matters: it is R12 Minor 3 mirrored. The page states, in its strongest tone, a doubt about a fact its own header asserts. What it could not check is whether the report was approved AGAIN since 21:00.

Fix:

- In `unknownState`, when `i.approvedAt` is known:
  - title "Could not check whether it was approved again since {approvedOn}";
  - short "Could not check for a newer approval".
- The same in Approve and share's note.
- Add a pure case: approved and rebuilt (and approved and edited) with `checkFailed` names the date and never reads "whether this report was approved".

Files: `src/lib/lessonWorkspace.ts`, `src/pages/TeacherLessonReportReview.tsx`.

### [Minor] 4. The notice changes after it is first said, and its live region can speak fragments

Evidence (code; not verified with a screen reader):

- **The name arrives late.** A background approval sets `meanwhile` with only the approver's id (`TeacherLessonReportReview.tsx:337`). The name query is enabled only after that (`:346`).
  - So the strip first renders "While this page was open, another teacher of this class or an admin approved this report…".
  - A few hundred ms later it renders "…Thầy Phạm Văn Sơn approved…".
  - The sentence changes under the teacher's eyes, and the polite region announces it twice. The dialog path does not have this: `onApprove` awaits `readApproverName` first (`:502`).
- **No `aria-atomic`.**
  - The region (`ReportReadiness.tsx:193`) holds `Dated`'s split text nodes (`:60-71`).
  - Without `aria-atomic="true"`, most screen readers speak only the node that changed: the name alone, or ". Nothing was sent." alone.
  - In the stop path that is the likely outcome. The first notice is set while the alert dialog is open and Radix has hidden the page (`stopForApproval`, `:527`), and only "Nothing was sent." is added after it closes (`:529-531`).

Why it matters: C9's point was that a screen-reader teacher hears, once and whole, who approved the report. As written, they may hear "Nothing was sent." with no subject, or a placeholder and then a name.

Fix:

- `aria-atomic="true"` on the region.
- Set the notice only once the approver's name read has settled, as the dialog does: in the meanwhile effect, `void readApproverName(by).then(() => setMeanwhile({ at, by }))` (4 s cap, then the generic words).
- In `stopForApproval`, read the name before `setMeanwhile`.
- A rendered case: the region's text is set once, and it contains the name.

Files: `src/components/lessonReports/ReportReadiness.tsx`, `src/pages/TeacherLessonReportReview.tsx`.

### [Minor] 5. On a tablet the bar repeats the strip's loss sentence; on a short phone the strip's copy is under the bar

Evidence:

- **At 768 x 1024** (`c9-phone-rebuilt-768x1024.png`):
  - the strip says "…This draft does not have any corrections made to the approved version." (y=617-639);
  - the bar under it says "Approving again replaces what families see now. This draft does not have any corrections made to the approved version." (y=931-951).
  - The loss sentence appears twice, with "replaces" said three times (title, bar line, button area) on one screen.
- **At 375 x 667** (`c9-phone-rebuilt-375x667.png`) the bar's short line shows. The strip's full sentence is behind the bar (only "Rebuilt: approving replaces the" at y=530). C9's "the full sentence stays in the strip on the same screen" is not what the capture shows.
- The bar shows `readiness.replaces` at any height over 740 px (`ReportReadiness.tsx:271-276`).

Why it matters: R12 Minor 4 removed exactly this kind of duplicate ("See why" twice). The warning still lands before any write, because the dialog says the whole loss. But the bar's long line is either redundant (the strip is in view) or the only copy in view (the strip is not).

Fix: the bar always says `REPLACE_SHORT` ("Approving again replaces what families see"), at every height.

- The strip carries the full sentence where the state is read, and the dialog carries it before anything is sent. That still meets R10 Major 2: the bar says what Approve again does, before the button.
- It also makes the bar the same height in every viewport, which removes the 740 px media query and the iPhone question in §7.
- Update `lesson-workspace.test.mjs:1324-1328`.

File: `src/components/lessonReports/ReportReadiness.tsx`.

### [Minor] 6. At 768 the section strip hides "Level defence" with no cue (the shell's; the lead's file)

Evidence:

- **At 768** (`c9-phone-*-768x1024.png`, y=90-130) the teacher's section strip ends at "Exam reports" (text x=629-709). Its line runs to x≈724.
  - No part of "Level defence" shows.
  - No fade is drawn: "rts" is at full ink. At 390 the fade is drawn (`c9-stale-approved-390.png`, "Lesson moni**tor**" fading).
  - R12's 768 frame showed "Leve" cut hard. Moving the strip into the page's column (`19d89a87`, `Layout.tsx:741-747`) narrowed it, so the cut now lands between two tabs.
- **The fade is decided once per route.** `SectionTabs` computes `more.right` in an effect keyed on `[shown, pathname, search]`, and observes only the scroller's own box (`SectionTabs.tsx:26-44`).
  - When the content grows after the first measure, the scroller's box does not change, so `more` stays false.
  - Content can grow from a section member that appears once the role or flags load, or from a web font arriving.
  - At 390 the four first tabs already overflow, so the stale answer happens to be right; at 768 it is not. This is my reading of the code; it fits both captures.

Why it matters: at 768 the sidebar shows "Class notes & reports" as one entry, so the strip is the only way to Level defence besides Quick jump. A teacher on a tablet sees four tabs and no sign of a fifth.

Fix:

- In `SectionTabs`:
  - `ro.observe(el.firstElementChild)` (the `ul`) as well as `el`;
  - call `update()` on `document.fonts?.ready`;
  - add `section?.members.length` to the effect's deps.
- Capture a teacher page at 768 x 1024 and check that the fade shows, or that part of "Level defence" does.

File: `src/components/SectionTabs.tsx` (shell, lead-only).

### [Minor] 7. The list and the pilot: a prize icon on a to-do, an action on two different lines, and the download under a third name

Evidence:

- **The icon.** `c9-list-1280.png` x=353-521, y=697-725: "Draft ready to review" carries the brass tone's default icon, Award, a rosette.
  - The list picks brass on purpose, "Something for the teacher to do, not something wrong" (`TeacherClassReports.tsx:102`).
  - But brass's default icon is for "a level, a rank, a reward" (`StatusBadge.tsx:9, 31`). The pilot's brass "New" passes `icon={null}`; the list does not.
  - It is in R12's `list-390.png` too, so it is not a regression; it was missed.
- **The alignment.** `c9-monitor-1280.png`: "Read it here" is on the title's line in a linked row (y=533 = title y=533), but centred between the two lines of an unlinked one (y=653 against the title's y=641). The row button is `items-center` (`TeacherLessonReports.tsx:158`) and holds one line in one row, two in the other.
- **The name.** The desktop description says "Once a report is approved, download every child's report as one zip." (`TeacherClassReports.tsx:237-238`). The page's one button is now "Download what families see" (R12 Minor 9).

Why it matters:

- The one "needs you" signal on the list reads as a medal.
- A right-hand action that moves between rows breaks the column the eye runs down.
- A third name for one download undoes R12 Minor 9's point.

Fix:

- `TeacherClassReports.tsx:102`: give the brass "ready" badge an icon that means waiting for you (for example `PenLine` or `Inbox`), or `icon={null}`.
- `TeacherLessonReports.tsx:158`: `items-start` on the row button, with "Read it here" `pt-0.5` (or `self-start`), so it sits on the title's line in every row.
- The list's description: "Once a report is approved, download what families see: every child's report in one zip."

Files: `src/pages/TeacherClassReports.tsx`, `src/pages/TeacherLessonReports.tsx`.

### [Minor] 8. The error page's new Lark branch tells the teacher to wait, under a filled "Reload", and to press a Back that may not be there (another session's change, `b23cf08b`)

Evidence (code; no capture):

- **The words.** While a Lark import runs in the tab, the error page replaces its body with: "Lark mics are being added to a lesson and the upload carries on. Press Back and reload once it has finished; a reload now stops it for a moment and it carries on after." (`copy/shell.ts:56`; `ErrorBoundary.tsx:94, 114-118`).
- **The primary is still a filled "Reload this page"**, with no qualifier (`:127-134`). A recording gets "Reload (recording continues)" (`error.reloadRecording`).
- **Back is drawn only when `resetKey` is set and `canGoBack()`** (`:143`). On the outer boundary or a fresh tab, the words say "Press Back" and there is no Back.
- **Nothing on this page says when the import "has finished".**
- For a stale chunk (the deploy case this change is for), the body that said a new version is out is replaced, so the teacher is not told why the page failed.

Why it matters: a teacher in the middle of adding a lesson's mics gets three instructions that disagree: wait, the filled button, and "it carries on after".

Fix: say one thing, and make the primary match it.

- **If a reload is safe** (the queue resumes, which the words already say): the primary "Reload (the Lark upload carries on)" as a new `error.reloadLark` pair. The body: "Lark mics are being added to a lesson. Reloading pauses the upload for a moment; it carries on by itself afterwards."
- **If a reload should wait:** make Try again the primary and Reload secondary, and say "Press Back" only when Back is drawn.
- Keep the chunk sentence first when `chunk` is true.

Files: `src/components/ErrorBoundary.tsx`, `src/lib/copy/shell.ts` (the Lark imports owner's change; the lead routes it).

### [Minor] 9. Small words and documents

One line each, with the fix:

- **`MOTION_SYSTEM.md:87`** describes Off in CSS as the `--hec-motion-*` tokens and `animate-spin`. It does not mention `a374c20b`'s rule, which sets every element's animation and transition to 0.01 ms (`index.css:2218-2224`) and stops the button's press (`button.tsx:50`).
  - **Fix:** add one sentence naming both.
- **`ResetPassword.tsx:250`** still draws the arrow as a text "→", the one decorative glyph left in my area after "One arrow form app-wide" (R9 Minor 8, eighth round).
  - **Fix:** `<ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />`, as `TextLink` now does.
- **`larkCarryOn`** (`lessonWorkspace.ts:2052`, another session's): "The person who started it can carry on: Record & transcripts > Recorded in class, press…" lost its verb when "sign in as…" went.
  - **Fix:** "…can carry on: open Record & transcripts > Recorded in class, press…".
- **"Not approved again: refused"** (`lessonWorkspace.ts:1852`; `c9-phone-refused-again-375x667.png` y=554) reads as "refused again".
  - **Fix:** title "Approving again was refused", short "Approving again: refused".
- **Carried:** the talk-time sentence from two places (`lessonMonitor.ts` `WORDING.talkRange`, `LessonRecord.tsx`); the playhead's two sentences (`SpeakerStrip.tsx`).

### Process notes (not scored)

- **Tests that read the source.** Many C9 cases in `lesson-workspace.test.mjs` assert the page's source text with regular expressions rather than its behaviour, for example `:1127`, `:1654-1656`, `:1699-1700`. A refactor that keeps the behaviour fails them; a change of behaviour that keeps the text passes them. The rendered cases (`:1912`, `:1934`, `:2005`) are the ones that prove the stop, PT409 and the live region. Prefer those.
- **The tools tab (KNOWN_ISSUES B8)** still sits over the focused strip's ring and border (`c9-stale-approved-390.png` x=411-455, y=725-780) and over "Staff only" (`c9-stale-check-failed-390.png` y=703-758).
- **Captures for next round:**
  - the approved-and-rebuilt state with a failed check (Minor 3);
  - the error page with a Lark import running (Minor 8);
  - a teacher page at 768 showing the strip's fade (Minor 6);
  - Voices failed at 390;
  - the loader, offline and error screens at 390 and 1280, light and dark.

## 5. What would raise each score to its bar

### Lesson workspace: 92.4 → 95 (2.6 points)

1. **Craft (4 → 5, +4.0)**, which alone reaches 96.4:
   - Minor 2 (the time once in the strip);
   - Minor 5 (the bar's short line at every height);
   - the talk-time sentence from one function, and the playhead's one sentence (carried since R5).
2. **Responsive (4 → 5, +1.6):** Minor 6 (the lead's `SectionTabs`), with a 768 x 1024 capture showing the fade.
3. **Beyond the bar:**
   - **Consistency (4 → 5):** `DetailsDisclosure` into the kit; `voiceGroupsFrame.ts` gone; one way of saying "replaces".
   - **Performance (4 → 5):** edits without a whole-draft `structuredClone`.
4. **Not scored, but they keep the lead's answer "no":**
   - Minor 1: the owner's paste, then the fallback dropped and the suite made to fail rather than skip;
   - Minors 3 and 4.

### Lesson reports list and pilot: 92.0 (at its bar)

Keep it there with Minor 7: the badge's icon, the "Read it here" line, the download's name. Craft then returns to 5 (96.0). Recapture the list and the pilot at 390.

### Voices: 96.0 (at its bar)

Keep it. Capture Voices failed at 390 (promised in R12), and Voices at 390 with Refresh on the title's line.

### Sign-in, reset, claim: 92.6 (at its bar)

Keep it there with:

- the reset arrow (Minor 9);
- the mark as an inline vector.

Performance stays at 4 until A41's gates are met.

### System screens and feedback: 90.4 → 92

1. **Minor 8 (+3.0, IH 4 → 5):** one instruction on the error page while a Lark import runs. That alone gives 93.4.
2. **Responsive (4 → 5, +1.6):** capture the loader, offline and error screens at 390 and 1280, light and dark (fifth round).
3. **Craft:** the mark.

## 6. Genuinely good: keep it

- **The stop is honest and quiet.**
  - When the approval moved, the dialog closes rather than offering a button that cannot work.
  - The strip names who approved it and when, and says "Nothing was sent.".
  - Focus lands on the strip once the dialog has really gone (`afterDialogClosed`).
  - When the newer approval cannot be read, the page says it could not check, instead of closing on silence (`:525-533, 565-579`).
- **A refusal belongs to the approval it was refused against** (`refusedFor`). Five places read it, so a newer approval ends it everywhere at once.
- **One loss sentence, held by a test** that fails on any other wording of the corrections (`lesson-workspace.test.mjs:1472-1479`).
- **The short bar line is CSS** (a height query), not script. Nothing re-renders on a resize.
- **`lifecycleChip` is a pure function with the lifecycle's own order.** A failure or a stop still comes first; an approval read is never taken back.
- **The refusal is read by its message**, so 40001 and PT409 are one refusal, while a real serialization failure is not swallowed.
- **`csp-headers.test.mjs` is the suite R10 Major 1 needed:**
  - it hashes the theme boot both as LF and as CRLF;
  - it fails on an unused hash and on `'unsafe-inline'`;
  - it holds Cloudflare's line length.
- **Off now reaches CSS with 0.01 ms, not `none`.** Code waiting for `transitionend` or `animationend` still gets its event.
- **The captures:** every promised frame was delivered, at its true size, including the fold that failed five rounds. The method works when each image is checked against its line.

## 7. What I could not judge

- **The live region with a real screen reader** (Minor 4): from code only.
- **The race between the old function and the guard** (Minor 1): from the SQL. The in-process Postgres has one connection, and the follow-up is not live.
- **A real iPhone.** The 740 px query uses the layout viewport's height. In Safari on a 390 x 844 iPhone the visible height with the toolbars is roughly 660-750 px, so which bar line shows depends on the browser. Minor 5's fix removes the question. Until then, a 390 x 664 capture would settle it.
- **Which check stopped `c9-stale-db-refused-1280.png`:** the same picture as the dialog's own stop, by design.
- **Approve and share's error at 390:** under the bar by geometry; seen at 1280 only.
- **No capture shows** Minor 3's state, the error page's Lark branch, or the stopped upload's "Done".
- **Not recaptured:** sign-in, reset, claim, feedback, and the loader / offline / error screens. R9's and R8's judgments stand.
- **Not run:** suites, type-check, lint, performance figures (read-only brief). The assertions were read, not executed.
- **Not fetched:** the deployed bundle.
- **Motion:** from code only.
