# Standing brief for every portal implementation agent (Waves C and D)

Your own prompt names your package, your branch, your files and your creative direction. This file is everything that is the same for all of you. Read it fully before touching anything.

## What Aurelia is

The premium evolution of the Happy English Club app: one coherent product for administrators, teachers, families, students, the front desk and finance, that reads as a bespoke commission for a premium international school. The app already wears the Ivory tokens everywhere, so this is NOT a recolouring. What is weak today, on almost every page:

- **Composition.** One stretched column of same-weight cards, cards inside cards, hierarchy carried by boxes instead of type and space.
- **Priority.** Pages show everything at equal volume instead of answering the role's question first (teacher: what needs me today? parent: how is my child doing? student: what do I do next? admin: what needs a decision?).
- **States.** A failed read often looks like "nothing here"; loading is bare text; empty states do not say why or what to do.
- **Wayfinding.** Features with no visible entry, links that lead nowhere, tabs that are not in the URL.
- **Motion.** Either absent or generic; it should confirm, explain or celebrate, briefly.

Premium here means: restraint, exact alignment, a clear typographic ladder (Newsreader serif for the few headlines, system sans for everything read or counted, tabular numerals), whitespace before borders, one accent (brass) used sparingly, colour only with meaning, every state designed, every interaction answered within 100-200 ms, nothing decorative moving.

## Read before you start

1. `AGENTS.md` at the repo root (the owner's rules; the sections about your area are binding).
2. `docs/project-aurelia/DESIGN_CONTRACT.md` (section 6 is the law for you), `docs/project-aurelia/DESIGN_SYSTEM.md` (the primitives in `@/components/aurelia` with examples), `docs/project-aurelia/MOTION_SYSTEM.md` (the motion components in `@/components/fx`), and `docs/DESIGN_SYSTEM.md` sections 10-16.
3. Your inventory file and package section (named in your prompt) and the baseline screenshots in `docs/project-aurelia/screenshots/before/`.
4. Every file you own, in full, before editing it.

## What you may change

- Layout, composition, order, typography, spacing, copy, icons, loading / empty / error / success states, accessibility (labels, roles, focus, keyboard), responsive behaviour, motion (only with the fx components and tokens), and the mapping of raw palette classes to tokens.
- The named defect fixes in your prompt, exactly as scoped there.
- New presentational components inside your package's own folder.

## What you may never change

- A write (insert, update, delete, upsert, rpc that writes, edge-function call that writes), a calculation, a price, a rounding, a status rule, a permission check, a route, a query-string or localStorage contract, a query's filters. A read query may change only where your prompt names it.
- Files you do not own. In particular the shell (`src/App.tsx`, `src/components/Layout.tsx`, `src/lib/navSections.ts`, `src/lib/breadcrumbs.ts`, `src/components/CommandPalette.tsx`, `NotificationBell.tsx`, `StartupGuard.tsx`, `SectionTabs.tsx`, `StudentNavBar.tsx`, `AdminTopBar.tsx`, `theme/UserMenu.tsx`, `src/pages/Index.tsx`, `Dashboard.tsx`) belongs to the navigation thread; `src/index.css`, `tailwind.config.ts`, `src/components/ui/**`, `src/components/aurelia/**`, `src/components/fx/**` belong to the foundation threads; `src/lib/**` money and rule modules, `src/hooks/**` data hooks, `supabase/**`, `scripts/**`, `src/integrations/**`, `src/content/**`, `src/components/leaderboard/**`, `public/reception-tv/**`, `preview/**`, `package.json`, lockfiles and `AGENTS.md` are read-only. If you need a change in a file you do not own, write it under "Needs the lead" in your status file with the exact change, and build the rest.
- Nothing may be fabricated: no invented number, trend, comparison, score, label of "accurate", or success. If the data is not on the page, the element is not on the page.

## How to build

- Wrap a page's content in `Page` and start it with `PageHeader`; use `Section`, `Surface`, `Split`, `Stat` / `StatRow`, `StatusBadge`, `EmptyState`, `ErrorState`, `Skeleton*`, the `DataTable` parts with `RowList` for phones, `FilterBar`, `UnderlineTabs`, `Money`, `ChartFrame`, `Timeline`. Do not rebuild these by hand and do not create a rival.
- Four states for every data region: loading (a skeleton shaped like the content), empty (the right kind: none / filtered / processing / forbidden / failed), failed (`ErrorState`, with Retry when the query has a `refetch`), ready. Read `isError` from the queries that already exist; never turn an error into `[]`.
- Phone first at 375 px, then 768, 1024, 1280, 1440. No horizontal scroll. Tables become `RowList` below `sm`. Primary action reachable by a thumb.
- Names never truncated. Status never colour alone. 44 px targets. Visible focus ring. Headings in order. Dialogs: verb labels, safe button focused, consequences stated (DESIGN_SYSTEM s.14).
- Money: `Money`, ink, sans, tabular, never animated, never green or red without its word.
- Motion budget per portal is in the contract (section 3). When in doubt, less.
- English first with Vietnamese beneath where the page already does it; new student / family strings go in `src/lib/copy/` (your prompt says which file you may append to) with a Vietnamese draft.
- Delete nothing that is imported anywhere. A file your inventory calls dead may be deleted only after you Grep the whole of `src/`, `scripts/` and `preview/` for its name and find no import; list every deletion in your status file.

## This machine

A shared 16 GB PC with other sessions working. You do NOT run `tsc`, `vite`, `eslint`, any test suite or a dev server. So: conservative TypeScript, every import path checked with Glob or Read, every prop of a primitive checked against its file, no clever generics, re-read each file after you edit it. The lead type-checks, renders and reviews the combined code and will send you corrections.

## Git

- First command: `git checkout -B <your branch> <the commit in your prompt>`.
- Commit after every file (`git add <paths>`; message `Aurelia <package id>: <what>`; last line `Co-Authored-By: Claude <model> <noreply@anthropic.com>`). Never push, never merge, never touch another worktree, never use `git stash`.

## Your status file

`docs/project-aurelia/status/<package id>.md`, created with your first commit and kept current:

1. First line: `Where I am / next step: ...`
2. A table of every screen, tab and dialog in your package: what was wrong, what you changed, the four states (yes / no / not applicable), phone form (yes / no), what is left.
3. Defect fixes made, each with file:line and the behaviour before and after.
4. Strings added (English and the Vietnamese draft).
5. Needs the lead (changes in files you do not own; fixtures the preview needs to show a state).
6. Needs backend (things the design wants that the data does not offer). Not built.
7. Files deleted, with the Grep that proved each dead.

## Your final message to the lead (at most 300 words)

Branch, `git log --oneline <base>..HEAD`, what changed per screen in one line each, what you did not do and why, what the lead must look at by eye and with which preview parameters, and anything you are unsure about. Do not claim something works: you have not run it. Say "written, not run".
