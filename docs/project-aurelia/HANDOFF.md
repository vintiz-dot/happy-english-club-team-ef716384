# Handoff and resume point

Where I am / next step (keep this line current): **PAUSED by the owner, 2 Dec 2026. Live: checkpoint 12 at `d8889138` (https://2aff4651.happy-class-mate.pages.dev); R13 reviews and scorecard on main (`d038e267`). LOCAL ONLY, NOT PUSHED, on `aurelia/cont` (`E:\hec-workurelia-cont`): the lead's R13 fixes and the C10 merges of admin, teacher, lesson reports and finance (money gate told, queued). Not merged: `aurelia/c10-stu` (stopped while finishing; last commit 6c596646, its status file C10-STU.md uncommitted in E:\hec-workurelia-c10-stu) and `aurelia/c10-fam` (stopped after its status commit df9c3a6f; read its section 5 for the lead's lines). TO RESUME: finish/merge stu and fam, run `node scripts/pgtest/run.mjs` and tsc, push, verify the deploy, write checkpoint 13, then R14 shots with `E:\hec-workurelia-cont-scratch\c14-shoot.mjs` (real time, fonts, preview checks) and six reviewers. Waiting on the owner: paste docs/sql/PASTE-2026-12-02b-lesson-report-approval-closes-the-old-door.sql.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md`. Full run 36,854 assertions / 180 suites, 0 failed. No edge function or migration changed. Waiting on the owner: paste docs/sql/PASTE-2026-12-02b-lesson-report-approval-closes-the-old-door.sql; the privacy sentences (decision 5); whether families keep a departed child's reports; a STAGING login (never production) for a signed-in run; B8 (the tools tab over a phone's last 12 px). NEXT: R13 independent re-reviews from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r13` (list `r13-shots.txt`, 172 shots); sign-in's prerendered form (A41). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md`. Three interfaces at their bars (family tuition 92/90, teacher home 97/95, class page 93.4/90). smart-family-payment v12 is live. Waiting on the owner: paste docs/sql/PASTE-2026-12-02-approval-guard-and-journal-invitations.sql; the privacy sentences (decision 5); whether families keep a departed child's reports; a STAGING login (never production) for a signed-in run. NEXT: R12 independent re-reviews of C8 from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r12` (list `r12-shots.txt`); sign-in's prerendered form (A41). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md`. The first interface at its bar: the family tuition statement (91/90). smart-family-payment v12 (the wait answer, A43) deployed 2 Dec on the owner's yes. Waiting on the owner: the privacy sentences (decision 5); a test login for a signed-in run; the class highlights upload session (aurelia/highlights) waits for the owner's word to commit. NEXT: R11 independent re-reviews of C7 from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r11`; sign-in's prerendered form (A41); A42 (the journal invitation needs a migration). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md`. Waiting on the owner: deploy smart-family-payment's wait answer (C6, built and tested, not deployed); the privacy sentences (decision 5); a test login for a signed-in run; the class highlights upload session (aurelia/highlights) waits for the owner's word to commit. NEXT: R10 independent re-reviews of C6 from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r10`; sign-in's prerendered form (A41); A42 (the journal invitation needs a migration). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md` (with a table answering the checkpoint 7 review). smart-family-payment v11 (the refusal of unreadable balances, A39) deployed 1 Dec on the owner's yes. Waiting on the owner: the privacy sentences (decision 5); a test login for a signed-in run. NEXT: R9 independent re-reviews of C5 from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r9`; sign-in performance (A41). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**

Previous state (kept for history): **30 Nov 2026 (stopped at the usage limit) - Integration branch HEAD holds every package, every area reviewed at least twice (`QUALITY_SCORECARD.md`: 66 to 86, none at its bar), and three of the seven last-round fix branches merged: `adm-sys-r3`, `fin-r3`, `adm-pc-r3` (lead read each diff; navigation suites pass; the calendar was checked in a browser). NOT type-checked or run as a whole since `8036647b`. NOT MERGED: `aurelia/homes-r5` (finished, 10 commits; read its diff first: its reset-password change shows the new-password form only for a recovery session, decided from the PASSWORD_RECOVERY event or the token's `amr` claim, and sends anyone else to the ChangePassword dialog. CHECK that a real recovery link still reaches the form before merging, or drop commits 9d263cff / 99917a5b / 6a3738bc's reset part). STOPPED MID-WORK by the lead, partial commits only, not reviewed: `aurelia/li-r3`, `aurelia/tch-pages-r3`, `aurelia/stu-pages-r3` (briefs: the R2 reviews of those areas; each branch's `git log 12353710..` shows what was done). NEXT: finish or re-run those three; merge; split the shell's strings out of `copy/auth.ts` and `copy/family.ts` (`PERFORMANCE_REPORT.md`); one `tsc`, full regression, unit suites and `vite build` on the final commit; an independent check of the last round's diffs; then RELEASE_READINESS and the per-portal status files (not written). Nothing is pushed or deployed.**

## To resume in a new context

1. Read `MASTER_BRIEF.md`, `DESIGN_CONTRACT.md`, `ACTIVE_THREADS.md`, this file. Do not restart the audit.
2. `git log --oneline a553c4d7..HEAD` on `claude/project-aurelia-hec-transformation-6d741d` shows what is integrated. `git branch --list "aurelia/*"` shows agent branches; a branch not yet merged is listed under "Awaiting integration" below.
3. The preview harness is the way to see pages without real data: launch entry `visual-ux-preview` (port 8091), `?screen=...&state=ok|error|empty&theme=light|dark&born=YYYY`. Headless screenshots: Chrome `--headless=new --force-prefers-reduced-motion --window-size=W,H --virtual-time-budget=30000 --screenshot=out.png URL` (a cold route comes out blank: take it twice).
4. The worktree needs `node_modules` as a junction to the main checkout's (`cmd //c mklink //J node_modules "<main>\node_modules"`); remove it only with `cmd //c rmdir node_modules`.

## Standing rules for this project

- Nothing is pushed to `main`, nothing is deployed, no migration is applied, no edge function is changed. The integration branch is the deliverable until the owner says otherwise.
- Agents edit and commit in their own worktrees and run no type-check, build or suite; the lead runs `node scripts/pgtest/run.mjs`, `node scripts/run-bun-tests.mjs`, `node scripts/design-tokens-check.mjs`, `node scripts/design-rollout-inventory.mjs` on the combined code.
- Money, payroll, recorder capture, biometric thresholds, RLS and routes are not changed by a restyle (`DESIGN_CONTRACT.md` section 6).

## Awaiting integration

See `IMPLEMENTATION_LEDGER.md`. Unmerged agent branches: `git branch --list "aurelia/*" --no-merged`.

## Decisions waiting on the owner (30 Nov 2026)

Work has continued on the default in the last column. Nothing here blocks the branch from being reviewed; several of them hold a score under its bar or leave a live problem in place.

### Do first (live today, not waiting for this branch)

| # | What | Default in force |
|---|---|---|
| 1 | **The test-admin account.** The create-administrator form had a "Use Test Admin" button with a fixed e-mail and a password in the source, so the password is in the shipped site. An October 2025 migration refers to that account. Delete the account or change its password. | Button and credentials removed on the branch; the account is untouched |
| 2 | **A child's lesson page shows a model's words and figures.** Text written by the analysis model was headed "Your teacher says", with a model-made level and machine-counted speaking figures. The school's rule is that a model-made level is staff-only until approved. Should a child see any of this? | Branch: level hidden, the rest under "the computer's notes, not checked by your teacher". The live site is unchanged |
| 3 | **Bonuses promised and never paid.** "+5 XP" for early homework and the daily check-in point have never been recorded (live counts, 30 Nov: 12 early markers and 548 check-ins, 0 points rows). Pay them (needs a small server change) or drop them for good? | Branch promises neither; nothing is paid |
| 4 | **The reception QR page** sends a signed-out visitor to sign-in on the live site. Ship that one fix now, ahead of the rest? | Fixed on the branch only |
| 5 | **Recorder privacy wording.** Screens say audio "never leaves" the school laptop and is "kept 3 hours"; the server pipeline sends audio to transcription services and a migration keeps it up to 7 days. Which sentences are true? Every such sentence is listed with file and line in `reviews/R1-LESSON-INTELLIGENCE.md`, answer (h). | Not touched |

### Product decisions that hold a score down

| # | What | Default in force |
|---|---|---|
| 6 | A parent opening Homework gives the child a check-in and a streak day. Some families share one login with the child. The family home now selects the first child, so a parent's first tap on Homework counts for that child without asking which. Should a family login's visit count? | Unchanged |
| 7 | Where an admin lands after sign-in: Schedule (today) or the new admin home. | Schedule |
| 8 | The whole-school position on a child's board ("38th of 40") and rank titles on classmates. | Branch: no titles; the school position only for the top ten |
| 9 | The register's marking changed from tap-to-cycle to choosing Present / Absent / Excused directly (one tap for Excused instead of two). | New control on the branch |
| 10 | The admin menu has seven headings (six were agreed earlier); the junior phone bar has five buttons (it had six). | As built |
| 11 | Four teacher-or-admin pages are now in the admin menu and do not ask for the admin unlock prompt (they never did by address). Should they? | No prompt, as before |
| 12 | Password length: 6 characters on sign-up, reset and change; 8 on claim. One rule? | Each screen states its own |
| 13 | A family login is offered the assistant whatever its children's ages; a child in the youngest band never is. | As built |
| 14 | Admins adding participation points (the button was hidden from them by a logic slip; restored as hidden). | Hidden |
| 15 | The journal's "New entry" buttons, missing since the 16 Nov staff release, were restored. Was the removal deliberate? | Restored |
| 16 | The old Voices header said "no voiceprint leaves the school laptop"; the rebuilt page does not say it. Restore, or say what is true? | Not shown |
| 17 | The teacher profile's notes box saves nothing (it used to say "saved"). Build saving (needs a table) or remove the box? | The box says the truth |

### Small server changes that would close a finding

| # | What | Why |
|---|---|---|
| 18 | One server read for overdue balances on the admin home (spec in `status/ADM-HOME.md`, round 3). | The browser works it out from every past bill and ignores carried credit; a family in credit can read as overdue |
| 19 | A dated policy so a family can read lessons of a class the child has left (condition in `status/FAM-HOME.md`). | The family register loses those lessons; the page can only say the list may be incomplete |
| 20 | Close the child's read of the model's lesson rows, if the answer to 2 is "no". | The page hides them; the login can still read them |
| 21 | A table for teacher notes, if the answer to 17 is "build it". | - |

### People this needs

| # | What |
|---|---|
| 22 | A native reader for about 500 new Vietnamese lines (all marked as drafts in `src/lib/copy/`). |
| 23 | Someone to use it on a real phone, including the Zalo in-app browser, and to watch the motion: nobody has. |
| 24 | A screen-reader and keyboard-only pass (`ACCESSIBILITY_REPORT.md`). |

### Shipping

| # | What | Default in force |
|---|---|---|
| 25 | The Newsreader display serif, self-hosted (217 kB of font files, fetched as needed). | On the branch |
| 26 | One release or by area (`ROLLBACK_PLAN.md` describes both). Every signed-in page is 10 to 15 % heavier in JavaScript than before (`PERFORMANCE_REPORT.md`). | Nothing ships until asked |

## Paste these four migrations, in this order (29 Nov 2026; none is applied)

1. `supabase/migrations/20261130090000_pay_early_and_checkin_points.sql`: pays +5 early bonus and +1 check-in (also the past ones). After it is live, restore the "+5 XP" line in `HowToEarnXP.tsx` and "+5 XP" in `streak.earlyBird` (studentPages.ts): they were removed because nothing paid them.
2. `20261130100000_family_reads_lessons_of_left_classes.sql`: then `registerMayBeShort` and its caveat in the family home can go.
3. `20261130110000_admin_balances_to_check.sql`: then wire the admin home's overdue rows to `admin_balances_to_check()` instead of reading every past bill.
4. `20261130120000_teacher_admin_notes.sql`: the notes box on the teacher profile saves from then on (until pasted it shows "could not be loaded").

Done and live 29 Nov 2026: admin lands on the new home; claim password 6 characters (page and `redeem-access-code` v6); recorder audio worded "secured end to end" (not verified end-to-end encrypted); a parent's Homework visit no longer counts. Not merged: the reset page's recovery-only gate (needs a real recovery link to prove the token claim).
