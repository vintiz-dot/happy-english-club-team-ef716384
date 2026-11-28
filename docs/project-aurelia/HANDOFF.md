# Handoff and resume point

Where I am / next step (keep this line current): **29 Nov 2026 (late) - Fifteen portal packages plus navigation and foundations are merged on the integration branch. Reviews R1 of the four homes all failed (57-75); round 2 correctives are running on `aurelia/{adm-home,tch-daily,fam-home,stu-home}-r2`. Also running: STU-LOOKING, LI-INTEGRATION, OPS, FIN-REPORTS, TCH-CLASSROOM. Not started: ADM-TEACHING, TCH-MATERIALS, FAM-SHELL, VOICE, a navigation correction (NAV-R2, from the four reviews' navigation findings), ADM-CLASSES part 2 (seven class sub-screens), CLEANUP. Next: merge each as it reports, one type-check per batch, re-render (`scratchpad/aurelia/aurelia-shot.sh`, phone via `/phone.html`), second review round (R2) of the four homes plus first reviews of finance, admin lists and profiles, auth, lesson workspace; then the final integrated review. See IMPLEMENTATION_LEDGER.md.**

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
| 9 | When to ship: one release, or portal by portal | nothing ships until asked |
