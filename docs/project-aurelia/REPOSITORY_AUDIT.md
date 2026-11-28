# Repository audit (lead, 28-29 Nov 2026)

Checked out: branch `claude/project-aurelia-hec-transformation-6d741d` (the integration branch), base commit `a553c4d7` ("Recorder: fill audio slips..."), working tree clean at the start. `origin/main` was `2cc108fb` when checked on 29 Nov. Nothing is pushed or deployed from this project.

Detailed inventories are written by the Wave A agents: `ARCHITECTURE.md`, `ROUTE_INVENTORY.md`, `ROLE_PERMISSION_MATRIX.md`, `NAVIGATION_REACHABILITY.md`, `PAGE_CONSOLIDATION_REGISTER.md`, `inventory/*.md`, `registry/*.json`. This file is what the lead verified directly.

## Stack

- Vite 5 + React 18 + TypeScript, Tailwind 3 with `tailwindcss-animate`, shadcn / Radix primitives in `src/components/ui/` (48 files), `react-router-dom` 7 with every route lazy (`src/App.tsx`, 64 page files in `src/pages/`), `@tanstack/react-query` 5.
- Supabase: auth, Postgres with RLS, edge functions (`supabase/functions`), storage; big buckets moving to Cloudflare R2 through the `hec-files` Worker. Cloudflare Pages builds `main`.
- Motion: `framer-motion` 12 only. Charts: `recharts` 2. No Playwright in the repo.
- Checks: `node scripts/pgtest/run.mjs` (includes the real app type-check), `node scripts/run-bun-tests.mjs`, `node scripts/design-tokens-check.mjs`, `node scripts/design-rollout-inventory.mjs`, `eslint`.

## What already exists (do not redo)

- **Ivory design system** (`docs/DESIGN_SYSTEM.md`): 55 `--hec-*` tokens under `[data-hec-theme="ivory"]` in light and dark, 70 contrast pairs checked by script, a bridge that re-points the shadcn names inside the scope, system-font type scale, a young scale, spacing / radius / shadow / focus / touch-target rules, the money pattern, the destructive-dialog recipe, a mapping table for rollout.
- **Signature motion tier** (`src/components/fx/`): `motion.ts` (durations, springs, stagger, the Full / Calm / Off level, loop slots), Arrive (first arrival of the day), InkRing, InkCheck, Tick, Seal, Carry, BrassEdge, LiveDot, NowLine, PaperPress, SpotlightCard, AnimatedNumber, Tide.
- **Age bands** (`src/lib/ageBand.ts`, `src/hooks/useAgeBand.tsx`): early / young / junior / teen homes in `src/components/student/home/`, the mascot Pip, moments gated to one per visit.
- **A previous premium pass** (`docs/EXPERIENCE_DESIGN_BRIEF.md`, status in K1a): teacher, admin, student and parent screens, phases 0-9 live on main. Open there: lesson-deck motion, teacher milestones, the feedback letter, family anniversary and recap (need server answers), command palette opening, a real-device pass, a screen-reader pass.
- **A preview harness** (`preview/visual-ux/`, launch entry `visual-ux-preview`, port 8091): the real pages over a fake Supabase client with made-up people; screens for student, family, teacher and admin, states ok / error / empty, light / dark, the child's year of birth.

## Baseline measurements

- `design-tokens-check`: PASS (70 pairs x 2 themes).
- `design-rollout-inventory`, in scope: 180 files, 959 raw palette classes, 169 hex, 67 rgb, 258 `dark:`, 99 name cuts, 282 legacy utilities. Excluded by earlier owner rulings: display boards (17 files), recorder (49), shared primitives (50), D dialogs and session guard (13). Aurelia's rule: these counts go down, never up.
- `pgtest` baseline: see `TEST_MATRIX.md` (run on 29 Nov before any change).
- Screenshots: `screenshots/before/` (Student Home in the four bands and dark, 1280 px, made-up data).

## Design findings from the baseline (lead)

1. Composition, not colour, is the gap. At 1280 px Student Home is one column of full-width cards with most of the screen empty; every card has the same weight; the progress area is a thin bar.
2. No shared page frame: each page builds its own header, container width, empty and error state and table. That is where the portals drift apart.
3. The serif changes per device (Palatino / Noto Serif / New York), so the headline identity is not HEC's own.
4. The student top navigation shows 14 or more items in one scrolling row at 1280 px.
5. Motion is consistent but slow at the top end (dialogs and pages at 420 ms).
6. The shell says "Dashboard / Happy English Club" on every role's home: a generic title where an editorial one belongs.

## Risks

- Money and payroll screens: figures come from `calculate-tuition` / `calculate-payroll`; a restyle must not move a figure, a rounding or a query (AGENTS.md).
- The recorder and lesson-monitor files are edited daily by other sessions (26 other sessions exist on this machine); high merge-conflict risk, and the recorder must never be disturbed while capturing.
- The three display boards and the reception TV app are deliberately outside the design system.
- This PC is shared (16 GB): agents must not run type-checks, builds or test suites in parallel; the lead runs one check on the combined code.
- Vietnamese copy needs a native reader; every new line is a draft until read.
