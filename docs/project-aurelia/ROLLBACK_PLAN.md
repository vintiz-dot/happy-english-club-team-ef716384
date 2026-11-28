# Rollback plan

## Where things stand

Nothing from this project is live. The work is on one local branch, `claude/project-aurelia-hec-transformation-6d741d`, cut from `a553c4d7`. It has not been pushed, `main` is untouched, no migration was written or applied, no edge function was changed or deployed, and no production row was read or written. Today there is nothing to roll back: leaving the branch unmerged is the rollback.

## What shipping would change

Only the browser app: files under `src/` and six font files under `public/fonts/newsreader/`. `index.html`, `package.json` and both lockfiles are unchanged (checked with `git diff --stat a553c4d7 HEAD`). So a release is one Cloudflare Pages build of `main`, and undoing it is one more build.

- No database object changes, so the database needs no rollback and old and new builds can run against it in any order.
- No edge function changes, so no function needs redeploying either way.
- New files under `public/fonts/newsreader/` (about 217 kB, loaded only when used) are harmless if left behind.
- Browser storage: one new localStorage key, `hec-nav-last-tab` (the last tab opened in each menu section; page paths only, no names), which an older build ignores. No IndexedDB change. The family home now sets the selected child to the first child when none is chosen, through the same setter and key the picker already uses.

## If it is shipped and must be undone

1. On `main`, revert the merge commit that brought the branch in: `git revert -m 1 <merge commit>` (one commit, because the branch should go in as a single `--no-ff` merge). Do not force-push `main`.
2. Push `main`. Cloudflare builds the previous app. Confirm on `happy-class-mate.pages.dev` that the bundle hash changed back (a green local build proves nothing about the site).
3. No function redeploy and no SQL is needed.
4. People with the site open keep the new build until they reload; the service worker picks up the old build on the next visit.

## Shipping in parts instead

The branch can also go in by area, because the packages were merged one by one and the shared foundations came first:

1. Foundations and navigation (`aurelia/design-system`, `aurelia/motion`, `aurelia/navigation`, `aurelia/navigation-r2`): tokens, primitives, the menu. Everything else needs these.
2. Fixes to defects that are live today and stand on their own (`KNOWN_ISSUES.md` section A): the family attendance read, the public feedback form, the test-admin shortcut, the register's failed-read guard, the offline screen. These are worth shipping even if nothing else is.
3. One portal at a time after that. A portal's packages and their corrective rounds are listed in `IMPLEMENTATION_LEDGER.md`; `FEATURE_REGISTRY.json` says which package touched which feature.

Cherry-picking by area needs its own type-check and regression run on the result; the checks recorded in `TEST_MATRIX.md` are for the whole branch only.

## Before any release

- The owner's go-ahead, in words. This project's instruction is that nothing deploys without it.
- A production build (`vite build`) has not been run on this branch yet; a release needs one, and `bun.lock` unchanged means Cloudflare's frozen install is unaffected (no dependency was added).
- The open items in `RELEASE_READINESS.md`.
