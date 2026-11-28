# Handoff and resume point

Where I am / next step (keep this line current): **29 Nov 2026 - Wave A (7 investigators) and Wave B (T02 design system, T03 motion) are running. Next: read each agent's files, merge T02 then T03 into the integration branch, type-check once, register the two showcase pages in the preview, judge them by eye, then cut Wave C packages from the inventories.**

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

- `aurelia/design-system` (T02) - not finished yet.
- `aurelia/motion` (T03) - not finished yet.

## Open decisions for the owner (work continues on the stated default)

| # | Question | Default in force |
|---|---|---|
| 1 | Self-hosted Newsreader as the display serif (about 150-300 kB once, cached), instead of the device's own serif | yes, on the branch |
| 2 | Vietnamese for every new line | drafts, listed for a native reader |
| 3 | When to ship: one release, or portal by portal | nothing ships until asked |
