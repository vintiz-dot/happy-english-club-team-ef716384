# Handoff and resume point

Where I am / next step (keep this line current): **4 Dec 2026, Claude lead on E: (`E:\hec-work\aurelia-cont`, branch `aurelia/cont`). ON MAIN AND LIVE: checkpoint 13 = the R13 reviews + corrective round C10 + the lead's R13 fixes, at `f20ac6f3` (https://c59d6481.happy-class-mate.pages.dev), marked **Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md`. The lesson report migration 20261202160000 is live. RUNNING: the six R14 reviews of checkpoint 13 (from `aurelia-cont-shots\r14`, 204 shots taken with `c14-shoot.mjs`). NEXT: copy `aurelia-cont-reviews\R14-*.md` into `reviews/`, the scorecard, then corrective round C11. Waiting on the owner: the family home's next-lesson line (a new read), a parent writing in the child's journal, B8; a STAGING login for a signed-in run.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md`. Full run 36,854 assertions / 180 suites, 0 failed. No edge function or migration changed. Waiting on the owner: paste docs/sql/PASTE-2026-12-02b-lesson-report-approval-closes-the-old-door.sql; the privacy sentences (decision 5); whether families keep a departed child's reports; a STAGING login (never production) for a signed-in run; B8 (the tools tab over a phone's last 12 px). NEXT: R13 independent re-reviews from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r13` (list `r13-shots.txt`, 172 shots); sign-in's prerendered form (A41). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md`. Three interfaces at their bars (family tuition 92/90, teacher home 97/95, class page 93.4/90). smart-family-payment v12 is live. Waiting on the owner: paste docs/sql/PASTE-2026-12-02-approval-guard-and-journal-invitations.sql; the privacy sentences (decision 5); whether families keep a departed child's reports; a STAGING login (never production) for a signed-in run. NEXT: R12 independent re-reviews of C8 from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r12` (list `r12-shots.txt`); sign-in's prerendered form (A41). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md`. The first interface at its bar: the family tuition statement (91/90). smart-family-payment v12 (the wait answer, A43) deployed 2 Dec on the owner's yes. Waiting on the owner: the privacy sentences (decision 5); a test login for a signed-in run; the class highlights upload session (aurelia/highlights) waits for the owner's word to commit. NEXT: R11 independent re-reviews of C7 from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r11`; sign-in's prerendered form (A41); A42 (the journal invitation needs a migration). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md`. Waiting on the owner: deploy smart-family-payment's wait answer (C6, built and tested, not deployed); the privacy sentences (decision 5); a test login for a signed-in run; the class highlights upload session (aurelia/highlights) waits for the owner's word to commit. NEXT: R10 independent re-reviews of C6 from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r10`; sign-in's prerendered form (A41); A42 (the journal invitation needs a migration). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**Aurelia final review ready** at the top of `IMPLEMENTATION_LEDGER.md` (with a table answering the checkpoint 7 review). smart-family-payment v11 (the refusal of unreadable balances, A39) deployed 1 Dec on the owner's yes. Waiting on the owner: the privacy sentences (decision 5); a test login for a signed-in run. NEXT: R9 independent re-reviews of C5 from `E:\hec-work\aurelia-cont-scratch\aurelia-cont-shots\r9`; sign-in performance (A41). The C: worktree `.claude/worktrees/aurelia-cont` is for the owner to remove.**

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

## Migrations to paste: none (checked 4 Dec 2026)

Every migration from `20261120090000` to `20261203140000` (69 files) is live in production. Checked read-only against
the catalog: every table, column, function, policy, trigger and index they create exists (304 objects; the one absent,
`zz_quiz_html`, is a helper its own migration drops); migrations that only replace functions by a line of the new body;
data migrations by what they write (curriculum lessons 90 / 90 / 90 / 64, the October 2025 reversal legs 10, the
`course-media` bucket and its two policies, the realtime policies, the 16 kHz floor 1500, no user foreign key left on
NO ACTION, `class-recordings` 100 MB, all 9 review-quiz homeworks with text). The approval guard: `authenticated` has
no EXECUTE on `approve_lesson_report`, and `approve_lesson_report_if_unchanged` raises PT409. Settled since 30 Nov by
these: the early and check-in points are paid, teacher notes save, a family reads lessons of a class the child left,
the admin home reads `admin_balances_to_check()`. Earlier settled (29 Nov): admin lands on the new home; claim password
6 characters; a parent's Homework visit no longer counts.

## Open decisions (4 Dec 2026)

### Truth and safety (live today)

| # | What | Default in force |
|---|---|---|
| 1 | **The test-admin account** whose password was in the shipped source. Delete it or change its password. | Button and credentials removed from the source; the account untouched |
| 2 | **A child's lesson page shows a model's words and figures** (A19). Should a child see them at all? If not, close the child's read of those rows (a policy). | Shown under "the computer's notes, not checked by your teacher"; level hidden |
| 3 | **Recorder privacy wording.** Screens say audio is "secured end to end"; the pipeline sends audio to transcription services and keeps it until 3 hours after the report. Which sentences are true? List: `reviews/R1-LESSON-INTELLIGENCE.md`, answer (h). | As worded 29 Nov |
| 4 | **A parent acting as the child**, in three places: the Journal (C11 shows a family only "About your child", read only, until you decide), hearts on classmates' videos sent with the child's id, and Homework's "Open" opening the child's answer box. One rule for all three; a Journal that writes for the child needs a server change. | C11's interim for the Journal; the other two unchanged |
| 5 | **ARASAAC pictograms** (Language Support) are CC BY-NC-SA, non-commercial; the school charges tuition. Confirm the use before it reaches families. | Teachers only |

### Product

| # | What | Default in force |
|---|---|---|
| 6 | A **next-lesson line** on the family home (a new read; R14 recommends it; the home is 94 against a bar of 95). | Not built |
| 7 | A **departed child's class reports**: a way back for the family? (R11 Minor 1, `status/C8-FAM.md` section 6) | Only the bill is offered |
| 8 | A child who left with a bill holding money is reached only from Tuition's "Children who have left" (A37). | As built |
| 9 | The whole-school position on a child's board and rank titles on classmates. | No titles; the school position only for the top ten |
| 10 | The register's marking: choosing Present / Absent / Excused directly (B3). | New control |
| 11 | The admin menu's seven headings (six agreed earlier); the junior phone bar's five buttons (it had six) (B4). | As built |
| 12 | Four teacher-or-admin pages in the admin menu without the admin unlock prompt. | No prompt, as before |
| 13 | A family login is offered the assistant whatever its children's ages. | As built |
| 14 | Admins adding participation points. | Hidden |
| 15 | The journal's "New entry" buttons were restored: was their removal on 16 Nov deliberate? | Restored |
| 16 | The Voices page's sentence about voiceprints not leaving the laptop (B5): restore, or say what is true? | Not shown |
| 17 | The classroom-tools tab may cover a phone's last 12 px of text (B8): dodge text (a smaller target more often) or a wider phone gutter on staff pages. | As built |

### Access and people

| # | What |
|---|---|
| 18 | A STAGING login (never production) for signed-in journeys, signed-in performance and INP, and the reset page's recovery-only gate (A31: needs a real recovery link). |
| 19 | A native reader for the Vietnamese drafts (`draft: true` in `src/lib/copy/`). |
| 20 | Someone on a real iPhone, in the Zalo in-app browser, watching motion at normal speed and 200 % zoom. |
| 21 | A screen-reader and keyboard pass by a person (`ACCESSIBILITY_REPORT.md`). |
| 22 | Housekeeping on this PC: remove the C: worktree `.claude/worktrees/aurelia-cont`; `npx wrangler login` (deploy listings). |
