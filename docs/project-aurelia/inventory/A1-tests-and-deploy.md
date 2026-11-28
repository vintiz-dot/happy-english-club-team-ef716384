# A1 - Tests, lint, build, dependencies and deploy (read-only inventory)

Nothing was run. Counts come from directory listings; behaviours from file headers. Base commit a553c4d7.

## 1. Test suites

### 1.1 `scripts/pgtest/*.test.mjs` - 133 files, driven by `node scripts/pgtest/run.mjs`
`run.mjs` holds a `SUITES` array (129 `file:` entries; 75 take no migrations). Each suite is a node script: pure-logic suites bundle a real `src/` or `supabase/functions` module with esbuild and run it in node; database suites start an in-process Postgres (pglite), apply the REAL migration files listed for the suite, and assert on grants, RLS, triggers and arithmetic. The prelude is a dozen tables, so a pass says the migration does what it intends, not that it fits production (`run.mjs` header). Helper files in the folder: `d4-functions-harness.mjs`, `d4-inputs-prelude.mjs`, `d4-prelude.mjs`, `guard-fingerprint.mjs`, `payhist.mjs`, `paylock.mjs`, `fixtures/`.

NOT listed in `run.mjs` (so `run.mjs` does not run them; they are run by hand or by another script, unverified): `approvals-lib`, `d4-approvals-review-probe`, `d4-approvals`, `ivory-scope`, `ledger-append-only`, `lesson-monitor-view`, `money-invariants-check`, `past-cancellations-check`, `review-d5-probes`, `sibling-hold`, `word-images`. NOTE: `ivory-scope.test.mjs` is the one that holds `isIvoryRoute`, the theme keys and `givenName`; a restyle that edits `src/lib/ivoryScope.ts` must run it directly (`node scripts/pgtest/ivory-scope.test.mjs`).

`public/_headers` says `scripts/pgtest/csp-headers.test.mjs` fails if the theme-boot inline script changes and its hash does not. That file does NOT exist in `scripts/pgtest/` in this checkout (listing). Treat the CSP hash as unprotected by tests: if `index.html`'s inline theme script changes, update the sha256 in `public/_headers` by hand (CSP is report-only today).

Areas covered (by file name; grouped):
- **Money, billing, payroll** (about 40): `tuition-pricing`, `tuition-bill-check`, `tuition-prior-balance`, `invoice-status`, `family-payment-month`, `family-payment-tx`, `recorded-payment-guard`, `historical-payments`, `reconciliation-*` (3), `cash-entry`, `money-format`, `money-write-paths`, `money-invariants-check`, `payroll-rows`, `payroll-sessions`, `class-tuition`, `class-overhead`, `closed-month-changes`, `since-paid-line`, `owing-month`, `payment-checks`, `reverse-deleted-payments`, `recurring-expenditures`, `ledger-append-only`, `leftover-dong`, `sibling-hold`, `sibling-swap`, `enrollment-discounts`, `enrollment-order`, `month-roster`, `merge-students`, `d4-*` (4), `review-d5-probes`, `past-cancellations-check`, `register-holes`.
- **Attendance, sessions, cancel**: `attendance-proof`, `cancelled-lessons`, `session-cancel-guard`, `session-evidence`, `session-guard-functions`, `uncancel-restores-marks`, `restore-transfer-marks`, `ta-standing`.
- **Stars / Pixel Pal**: `stars-link`, `stars-records`, `stars-sync`, `stars-sync-core`, `stars-sync-engine`, `stars-sync-homework`, `stars-sync-upgrade`.
- **Recorder, lesson monitor, reports, voice** (about 35): `recorder*` (about 10), `lesson-monitor*` (6), `lesson-reports`, `lesson-report-*` (5), `session-class-report`, `speaker-board`, `lesson-speaker-marks`, `mic-map`, `voice-*` (7), `recorded-lesson-state`, `audit-clips*` (2).
- **Lesson decks and plays**: `lesson-decks-lib`, `lesson-decks-lab`, `lesson-decks-copies`, `lesson-plays`, `lesson-quiz-lib`, `curriculum-lessons`, `class-deck-state`, `course-media`.
- **Students/families/children surfaces**: `homework-for-present`, `homework-grading`, `student-homework`, `week-homework`, `video-homework`, `video-homework-rules`, `language-support`, `language-support-lib`, `level-defense`, `vocab-daily-cap`, `word-images`, `work-gallery`, `leaderboard`, `leaderboard-board`, `student-report`, `reception-display`, `class-access-request`.
- **Storage / R2 / edge**: `file-store-access`, `file-store-client`, `hec-files-worker`, `edge-file-store`, `copy-bucket`, `shrink-stored`, `recorder-audio-in-r2`, `edge-functions` (type-checks all functions with remote imports stubbed; no Deno here), `mirrors` (shared-module copies must be identical), `chat-assistant`, `ai-actions`, `assistant-absence`, `analysis-claude-fallback`.
- **Frontend-structure suites (the ones a UI change touches)**: `app-typecheck` (runs `tsc --noEmit -p tsconfig.app.json` and asserts files were loaded; root `tsc --noEmit` checks nothing because `tsconfig.json` is a solution file), `nav-sections` (`src/lib/navSections.ts`: every route reachable before a menu merge stays reachable, no duplicates), `breadcrumbs` (`APP_ROUTES` equals App.tsx routes), `ivory-scope` (not in run.mjs), `signup-form` (F-01), `pending-click` (async button busy state), `chunk-reload`, `lesson-decks-copies` (teacher and student copies of every deck), `closed-month-changes`, `voice-award-overlay`, `week-homework`, `cash-entry`, `money-format`.
There is NO browser/E2E/visual test (no Playwright for the app, A-series plan says so); `scripts/a11y-teacher/` has a teacher-stability script and `scripts/recorder/browser.test.mjs` a recorder browser test (neither read; not in a standard command).

### 1.2 `scripts/*.test.ts` - 18 bun suites, run with `node scripts/run-bun-tests.mjs` (`npm run test:bun`)
`ageBand`, `attendanceProof`, `checkProblems`, `enrolledMonths`, `familyDashboardBatch`, `functionError`, `paymentMonth`, `payrollCalculation`, `restPaging`, `richTextEditor`, `richTextReview`, `sessionGuard`, `shellQueries`, `shrinkPhoto`, `siblingDiscount`, `siblingRetry`, `speechFile`, `tuitionRows`. The runner reads `scripts/*.test.ts` each time and calls `npx --yes bun test <files>`. Do NOT run `bun test scripts` (it also collects the pgtest `.mjs` scripts and hangs; run-bun-tests.mjs header).
UI-relevant: `ageBand`, `checkProblems` (the red Reports badge list), `shellQueries`, `familyDashboardBatch`, `tuitionRows`, `richText*`.

### 1.3 Other check scripts
- `node scripts/design-tokens-check.mjs`: reads `src/index.css` and `tailwind.config.ts`; fails when a custom property exists in light but not dark, the two dark scopes differ, a `var(--hec-*)` is undefined, the young scale overrides a colour, a documented text/surface pair is under its WCAG threshold in either theme, the Signature-tier tokens are wrong or not zeroed under reduced motion, or the Tide shift of `paper` exceeds 4 degrees / 2 percent. It prints markdown tables pasted into `docs/DESIGN_SYSTEM.md`.
- `node scripts/design-rollout-inventory.mjs [--json out.json] [--md out.md]`: per `.ts/.tsx` file counts of hard-coded Tailwind palette classes, hex, rgb()/hsl(), `dark:` variants, truncate/line-clamp sites, and legacy decorative utilities (`glass*`, `backdrop-blur*`, `text-shimmer`, aurora/citrus/glacier/mint/night, `animate-float*`, `shadow-q*`, `shadow-premium*`, `hover:scale-*`). Read-only unless an output flag is given. EXCLUDES the display boards (`components/leaderboard/`), the session-guard dialogs, the recorder, audit clips, `components/ui/` and `src/integrations/`.
- `.github/workflows/hec-docs.yml` is the ONLY workflow in the repo (paths: `hec-docs/**`, `src/lib/hecDocs/**`, `public/hec-docs/**`); it runs hec-docs' own Playwright baselines. No workflow runs lint, tsc, pgtest or bun for the web app (listing of `.github/workflows`). `docs/project-aurelia/HANDOFF.md` mentions `.github/workflows/deploy-pages.yml`; that file is not in this checkout (unverified).

## 2. Lint and type config
- `eslint.config.js`: `typescript-eslint` recommended + `react-hooks` recommended + `react-refresh/only-export-components` (warn, constants allowed); `@typescript-eslint/no-unused-vars` is OFF; ignores `dist`, `hec-docs`, `ios-phone-mic`. `npm run lint` = `eslint .`. ecmaVersion 2020, browser globals.
- `tsconfig.app.json`: `strict: false`, `noImplicitAny: false`, `noUnusedLocals/Parameters: false`, target ES2020, bundler resolution, `@/*` to `./src/*`, includes `src` only. `tsconfig.json` is a solution file (see above).
- `components.json` (shadcn config), `postcss.config.js`, `tailwind.config.ts` (`darkMode: ["class"]`; plugins include `tailwindcss-animate`, `@tailwindcss/typography` as dev dependency).
- hec-docs and hec-files/worker have their own `package.json`, tsconfig and (hec-docs) eslint config; the root lint ignores `hec-docs`.

## 3. Build config
- `vite.config.ts` (27 lines): plugins `@vitejs/plugin-react-swc`, `mcpPlugin()` from `@lovable.dev/mcp-js/stacks/supabase/vite` (only when `process.platform !== "win32"`; it regenerates `supabase/functions/mcp/index.ts`), `componentTagger()` (`lovable-tagger`) in development mode only; alias `@` to `./src`; dev server host `::`, port 8080.
- NO `build` options: no `manualChunks`, no `rollupOptions`, no `chunkSizeWarningLimit`, no `target`. Chunking is Vite/Rollup default plus the lazy route imports. Scripts: `dev`, `build` (`vite build`), `build:dev`, `lint`, `preview`, `test:bun`, `test:pg`.
- `.claude/launch.json` configs: `dev` (port 8080) and `visual-ux-preview` (`preview/visual-ux/vite.config.ts`, port 8091; the fake-Supabase preview harness).
- Hosting: Cloudflare Pages builds `main` (AGENTS.md); `public/_redirects` SPA fallback; `public/_headers` CSP report-only plus `functions/csp-report.js`. Cloudflare installs with a FROZEN `bun.lock`: a new dependency must update both `package-lock.json` and `bun.lock` (AGENTS.md "Checking a change"). A failed deploy shows in `wrangler pages deployment list --project-name happy-class-mate`.
- PWA: `public/manifest.json`, `public/service-worker.js` (cache `happy-class-mate-v1`), registered only when `import.meta.env.PROD` (`src/main.tsx`).
- Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_HEC_FILES_URL`, `VITE_HEC_DOCS_PRINTER_URL`, `VITE_VISEME_HEAD_URL`, `VITE_BUILD_HASH`; `.env` and `.env.example` exist at the root (contents not read).

## 4. Dependencies relevant to UI (`package.json`)
| Area | Packages (version range) |
|---|---|
| Framework | react / react-dom ^18.3.1, react-router-dom ^7.13.0, @tanstack/react-query ^5.83.0 |
| Primitives | 27 `@radix-ui/react-*` packages (accordion, alert-dialog, aspect-ratio, avatar, checkbox, collapsible, context-menu, dialog, dropdown-menu, hover-card, label, menubar, navigation-menu, popover, progress, radio-group, scroll-area, select, separator, slider, slot, switch, tabs, toast, toggle, toggle-group, tooltip, visually-hidden), `cmdk` ^1.1.1, `vaul` ^0.9.9 (drawer), `sonner` ^1.7.4, `input-otp`, `embla-carousel-react`, `react-resizable-panels` ^2.1.9, `react-day-picker` ^8.10.1 |
| Styling | tailwindcss ^3.4.17, `tailwindcss-animate`, `@tailwindcss/typography`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react` ^0.462.0 (icons), `next-themes` ^0.3.0 |
| Motion | `framer-motion` ^12.23.26 (the only motion library; 72 files import it statically) |
| Charts | `recharts` ^2.15.4 (10 files, static import: lands in whichever route chunk first imports it) |
| Forms | react-hook-form ^7.61.1, @hookform/resolvers, zod ^3.25.76 |
| Editor | `@tiptap/*` 3.32.2 pinned (2 files static) |
| Drag and drop | `@dnd-kit/*` (4 files) |
| Dates | `date-fns` ^3.6.0 (46 files), `date-fns-tz`, `dayjs` (2 files direct; wrapper `src/lib/date`) |
| Heavy, lazy-loaded | `jspdf` (3 files, dynamic import), `html2canvas` (4, dynamic), `microsoft-cognitiveservices-speech-sdk` (1, dynamic), `onnxruntime-web` (1: `src/lib/voiceAward/listener/embedWorker.ts`, a worker), `jszip` (3, static), `fuse.js` (2, static), `dompurify` |
| Platform | `@supabase/supabase-js` ^2.75.0 |
| History | `@lovable.dev/mcp-js` ^3.3.0, `lovable-tagger` ^1.1.10 (build-time only) |
There is no component library beyond shadcn/Radix and no CSS-in-JS. Adding a dependency touches the shared files rule: `package.json` and both lockfiles have one writer (the session lead).

## 5. Bundle and performance notes
- Every route in `App.tsx` is `lazy(() => import(...))` (60 page imports + `TuitionReviewQueue`); `AnnouncementRenderer`, `RecorderBoot`, `VoiceAwardOverlay` are `lazyRetry` (one retry then a "new version" toast, `src/lib/lazyRetry.ts`). The always-loaded shell (`App.tsx` static imports) pulls `Layout` indirectly only through pages, so each page chunk includes `Layout` and its sidebar code (every page renders its own `<Layout>`), `framer-motion`, lucide icons it uses, `CommandPalette`, `ClassroomToolsLauncher`, `AssistantLauncher`, `NotificationBell`. Whether Rollup hoists these into a shared chunk was not measured (unverified; no build output read).
- Static imports in the shell: `StudentProfileProvider`, `AgeBandRoot`, `IvoryScope` (+ next-themes), `ProtectedRoute`, `StartupGuard`, `NavProgress`, `ProfilePicker`, `AuthProvider`, `VoiceAwardProvider` (903 lines; the listener loads only when switched on).
- Fonts and images: `index.html` preconnects to Supabase; fonts are in `src/index.css`/`public` (not inspected: unverified how fonts load).
- `src/index.css` is 2,026 lines and ships whole to every route, including the legacy decorative utilities (glass, gemini, nova, holo-card, starfield).
- A stale tab after a deploy reloads the same URL once on a chunk error (`src/lib/chunkReload.ts`); never reloads while a lesson is recording.
- `staleTime` 60 s and `retry: 1` for react-query (App.tsx l.95-104); the shell caches the child list via `useShellQueries`.
- Large single files that load on their route: `TeacherTranscripts` 1,804 lines, `TeacherSmartUpload` 1,298, `HighScores`/`StarBoard`/`NightLeague` (display boards, 1,925/1,675/1,525), `StarsSyncTab` 1,255. See ARCHITECTURE.md 7.1.

## 6. What a UI-only change must run
A UI-only change (no SQL, no edge function, no `_lib` change) in `src/`:
1. `npx tsc --noEmit -p tsconfig.app.json` (or let `app-typecheck` do it). Never `tsc --noEmit` at the root.
2. `node scripts/design-tokens-check.mjs` whenever `src/index.css` or `tailwind.config.ts` changes (tokens, dark scope, young scale, contrast pairs).
3. `node scripts/design-rollout-inventory.mjs` to see legacy utility and palette counts move the right way (read-only).
4. `node scripts/pgtest/run.mjs` once on the combined code (includes `app-typecheck`, `nav-sections`, `breadcrumbs`, `signup-form`, `mirrors`, `pending-click`, `chunk-reload`, `lesson-decks-copies`). It is slow and memory-heavy; the lead runs one, agents do not (`docs/project-aurelia/ACTIVE_THREADS.md`, "Safe concurrency").
5. `node scripts/pgtest/ivory-scope.test.mjs` directly when `src/lib/ivoryScope.ts` or `givenName.ts` changes (not in run.mjs).
6. `node scripts/run-bun-tests.mjs` when touching `ageBand`, `checkProblems`, `shellQueries`, `tuitionRows`, `familyDashboardBatch`, rich-text, or the money helpers' UI wrappers.
7. `npm run lint` (`eslint .`); `no-unused-vars` is off, so lint will not flag dead code.
8. `npm run build` (`vite build`) to confirm the bundle builds; on Windows the MCP plugin is skipped on purpose.
Conditional:
- Route added, removed or renamed: update `APP_ROUTES` in `src/lib/breadcrumbs.ts`, `navSections.ts` (nav-sections test), `ADMIN_ONLY_SEGMENTS` in `src/lib/paletteOwner.ts`, `IVORY_ROUTES` if per-role.
- Student surface text: add `{en, vi, draft:true}` entries to the right `src/lib/copy/*.ts` file.
- Edited `index.html`'s inline theme script: update the CSP sha256 in `public/_headers` (no test guards this here).
- Touched `src/lib/hecDocs/engine.generated.js` or `public/hec-docs/`: do NOT edit; change `hec-docs/templates/` and rebuild there.
- Touched `public/reception-tv/`: ES5 only; `npx acorn@8.14.0 --ecma5 --silent public/reception-tv/app.js` must pass.
- Edited a payroll, tuition, payment or attendance screen: also run `bun test scripts/payrollCalculation.test.ts` via the bun runner and the pgtest money suites in run.mjs; keep reading server figures (`ROLE_PERMISSION_MATRIX.md` boundary 6).
- Visual verification: preview harness `preview/visual-ux/` (launch config `visual-ux-preview`, port 8091) with a fake Supabase client, no real children's data; no automated visual regression exists.
- Pushing: `git fetch origin main` then rebase, rerun the combined checks, `git push origin HEAD:main` (Cloudflare builds it). Edge functions touched by a change are redeployed by the same session (AGENTS.md "Deploying"). Migrations are only handed to the owner.
