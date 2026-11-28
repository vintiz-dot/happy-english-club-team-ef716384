# Handoff and resume point

Where I am / next step (keep this line current): **30 Nov 2026 - Every planned package is merged on the integration branch (25 portal packages, navigation rounds 1-2, foundations, the lesson workspace, voice admin, the preview coverage). Reviews: R1 and R2 of the four homes are in `reviews/` (R2 scores 70-79; none passes 95). Round 3 correctives: `adm-home-r3` and `fam-home-r3` merged; `tch-daily-r3` and `stu-home-r3` running. Next, in order: (1) merge the two running r3 branches, type-check, read `scratchpad/aurelia/aurelia-pgtest-run3.log` (clean full regression run started at 8714200e) and its `-bun.log`; (2) launch R3 reviews of the four homes and FIRST reviews of everything else from the screenshot set in `scratchpad/aurelia/review/w/` (sign-in, finance, admin done by job b7d814vm2; a second batch is still to capture: teacher grading / class / materials / lesson workspace, student doing / looking, operations, voice: screen ids in PREVIEW_SCREENS.md), plus one engineering QA review of the whole diff for writes, queries and permissions; (3) corrective rounds from those; (4) CLEANUP (dead files, AGENTS.md line citing the deleted HomeworkGrading, VIETNAMESE_DRAFTS list of new keys); (5) final integrated review, QUALITY_SCORECARD.md, TEST_MATRIX.md, RELEASE_READINESS.md, ROLLBACK_PLAN.md. Lead to-dos noted by agents: the agenda's register deep link (ADM-HOME status, round 3), AssistantLauncher should use `--hec-bottom-bar`, page files that still pass title "Dashboard".**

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

## Open decisions for the owner (work continues on the stated default)

| # | Question | Default in force |
|---|---|---|
| 1 | Self-hosted Newsreader as the display serif (about 150-300 kB once, cached), instead of the device's own serif | yes, on the branch |
| 2 | Vietnamese for every new line | drafts, listed for a native reader |
| 3 | Two recorder screens say audio "never leaves" the school laptop while the server pipeline sends it to Groq and Cloudflare; one says audio is kept 3 hours while a migration keeps it up to 7 days. Which wording is true? | privacy wording is not touched |
| 4 | The reception QR page `/feedback` sends signed-out visitors to sign-in on the live site (fixed on the branch). Ship that one fix now? | waits with the branch |
| 5 | Should admins land on the new admin home after sign-in (today they land on Schedule)? | unchanged |
| 6 | Should admins be able to add participation points (the button was hidden from them by a logic slip; restored as hidden)? On which date? | hidden, as before |
| 7 | A parent opening Homework gives the child a point and moves the streak; young children also use the family login. Keep? | unchanged |
| 8 | The create-administrator form has a "Use Test Admin" button that fills a fixed e-mail and a password kept in the source. Remove it, and check whether that account exists? | untouched |
| 9 | The old admin Voices header said "no voiceprint leaves the school laptop"; the rebuilt page no longer says it (wording under review). Restore, or say what is true? | removed |
| 10 | Families can read a lesson only while the child's enrolment in that class is current, so the family register loses lessons of a class the child left. A dated policy would fix it (condition in status/FAM-HOME.md). Approve the migration? | page says the list may be incomplete |
| 11 | Replace the admin home's heavy overdue read with one server function (spec in status/ADM-HOME.md, round 3)? | unchanged; estimate labelled as an estimate |
| 12 | The student lesson page shows a "share of class talk" figure from older transcript data. Keep or remove? | unchanged |
| 13 | The journal's "New entry" buttons, missing since the 16 Nov staff release, were restored. Was the removal deliberate? | restored |
| 14 | When to ship: one release, or portal by portal | nothing ships until asked |
