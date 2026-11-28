# Project Aurelia - the shared design contract (v1)

Status: approved by the lead on 29 Nov 2026. Every implementation agent builds against this file. If a portal needs something that is not here, it asks the lead; it does not invent a second system.

Aurelia is Ivory evolved, not replaced. Everything in `docs/DESIGN_SYSTEM.md` still holds (tokens, the scope rule, names never truncated, the money pattern, state colours, the display boards excluded). This contract only ADDS. No existing token changes value in v1, so no existing screen changes until it opts in.

## 0. What the audit found (why these additions)

- The Ivory tokens, the motion kit (`src/components/fx/`) and the age bands are live and good. The weakness is composition: at desktop width most pages are one stretched column of identical cards (see `screenshots/before/`), hierarchy is carried by cards instead of type and space, and there is no shared page frame, so every page invents its header, its empty state and its table.
- Type: the display serif is whatever the device has (Palatino, Noto Serif, New York). The identity changes per platform.
- Motion: durations are 140 / 240 / 420 / 700 / 1200 ms. Dialogs and pages at 420 ms are slower than the 220-360 ms the owner asked for.
- Charts have no palette of their own.

## 1. Typography

- Display serif: **Newsreader** (variable, weight 400-600, with its italic), self-hosted from `public/fonts/newsreader/` as woff2, subsets `latin`, `latin-ext`, `vietnamese` with `unicode-range`, `font-display: swap`, plus a metric-adjusted local fallback face so the swap does not shift layout. Licence: SIL OFL 1.1, the licence text sits beside the files. No CDN, no new npm dependency (the files are copied from the `@fontsource-variable/newsreader` package once).
- `--hec-font-display: "Newsreader", "Newsreader Fallback", ui-serif, "Palatino Linotype", "Noto Serif", "Times New Roman", serif;`
- Body sans stays the system stack (zero bytes, excellent Vietnamese, already tuned).
- New sizes (Tailwind `text-hec-hero`, `text-hec-figure`):
  - `--hec-text-hero: clamp(2.25rem, 1.55rem + 3vw, 3.5rem)`, line height 1.12, letter-spacing -0.015em. One per landing page at most; serif.
  - `--hec-text-figure: clamp(1.75rem, 1.5rem + 1vw, 2.25rem)`, line height 1.15. Key numbers; SANS, `tabular-nums`.
- Serif is for: page titles, greetings, milestones, parent-facing story headings. Never for numbers that are compared, buttons, inputs, tables, navigation.
- Line heights stay generous where a name can appear (Vietnamese stacked marks): never below 1.12 for the hero and never `leading-none`.

## 2. Colour

No palette value changes. The owner's suggested Aurelia palette maps onto existing roles:

| Aurelia name | Ivory token (unchanged) |
|---|---|
| Canvas | `hec-paper` |
| Primary surface | `hec-surface` / `hec-raised` |
| Secondary surface, Linen | `hec-sunken` |
| Midnight ink / secondary ink | `hec-ink` / `hec-ink-soft` |
| Champagne | `hec-brass` (text) / `hec-brass-fill` (fill). Champagne #B39A68 itself is 2.6:1 on the canvas, so it cannot carry text or a control edge |
| Sage, Success | `hec-leaf` |
| Warning / Error | `hec-warn` / `hec-danger` |

Added, in both themes, checked by `scripts/design-tokens-check.mjs`:

- `--hec-chart-1` .. `--hec-chart-5`: categorical series, each at least 3:1 on `surface` and `raised`, distinguishable in greyscale by lightness steps. Order: ink blue, brass, leaf, clay, slate.
- `--hec-chart-grid` (= line), `--hec-chart-axis` (= ink-faint), `--hec-chart-track` (= sunken).
- Tailwind: `hec-chart-1`..`5` as colours (`fill-`, `stroke-`, `bg-`, `text-`).

## 3. Motion tokens (semantic)

Existing `--hec-dur-1..5` stay. Added, zeroed by the same reduced-motion block, mirrored in `src/components/fx/motion.ts` as `motionDur` (seconds):

| Token | Value | Tailwind | Use |
|---|---|---|---|
| `--hec-motion-press` | 100 ms | `duration-hec-press` | button compression, checkbox |
| `--hec-motion-hover` | 140 ms | `duration-hec-hover` | hover, focus, colour |
| `--hec-motion-menu` | 180 ms | `duration-hec-menu` | tooltip, menu, popover |
| `--hec-motion-tab` | 200 ms | `duration-hec-tab` | tab indicator, accordion |
| `--hec-motion-overlay` | 280 ms | `duration-hec-overlay` | dialog, drawer, sheet |
| `--hec-motion-page` | 320 ms | `duration-hec-page` | page entrance |
| `--hec-motion-data` | 560 ms | `duration-hec-data` | chart and ring reveal |
| `--hec-motion-celebrate` | 900 ms | `duration-hec-celebrate` | achievement |

Easing: `--hec-ease` (enter / respond), `--hec-ease-in-out` (move), `--hec-ease-draw` (ink along a path). Springs only from `motion.ts`.

Motion character per portal (same tokens, different amounts): admin precise and subtle; teacher immediate (nothing above `tab` on a repeated task); family warm and narrative (reveals may use `data`); student expressive (the only place `celebrate` and the `reward` spring may appear); finance and reception restrained (nothing animates a money figure); Lesson Intelligence informative (the playhead and real levels move, nothing decorative).

Hard rules: transform / opacity / clip-path only; never block input; an entrance never sets `pointer-events: none`; nothing replays on re-render (remember the last shown value); respect `useMotionLevel()` (full / calm / off) and the OS reduced-motion request; at most two loops on a screen (`useLoopSlot`).

## 4. Layout and component primitives: `src/components/aurelia/`

One import path for every portal: `@/components/aurelia`. All are presentational: they take data and callbacks, they never fetch.

| Primitive | Contract |
|---|---|
| `Page` | `variant: "reading" (max-w-3xl) / "workspace" (max-w-6xl) / "wide" (max-w-[90rem]) / "full"`; gutters `px-4 sm:px-6 lg:px-8`; vertical rhythm `space-y-8 lg:space-y-12` |
| `PageHeader` | `eyebrow?`, `title` (serif, `text-hec-display` or `hero`), `description?`, `meta?`, `actions?` (wraps under the title on a phone, primary action full width), `breadcrumb?` |
| `Section` | `title?`, `description?`, `action?`, `children`. No card by default: a hairline above and space. `as` for the heading level |
| `Surface` | `tone: "plain" / "raised" / "sunken" / "honey" / "quiet"`, `padding`, `interactive?` (hover lift by shadow fade, focus ring). The one card recipe |
| `Split` | two-column editorial grid: `main` and `aside`, `lg:grid-cols-12` (8 + 4 or 7 + 5), single column below `lg` with a declared order |
| `Stat`, `StatRow` | `label`, `value` (already formatted), `unit?`, `period?`, `comparison?` (text, with direction word, never colour alone), `hint?`, `action?` (link). Inline, not a big card. `StatRow` divides with hairlines |
| `StatusBadge` | `tone: neutral / success / warn / danger / brass`, icon + word always |
| `EmptyState` | `kind: "none" / "filtered" / "processing" / "forbidden" / "failed"`, `title`, `body?`, `action?`. Each kind has its own icon and default wording |
| `ErrorState` | `title`, `body?`, `onRetry?`, `retrying?`. `role="alert"`. Never shows a stack trace |
| `Skeleton*` | `SkeletonText`, `SkeletonRows`, `SkeletonCard`, shaped like the content, no shimmer sweep (a slow opacity pulse, off under reduced motion) |
| `DataTable` parts | `Table`, `Thead` (sticky), `Th` (`numeric?`, `sortable?` with `aria-sort`), `Tr` (`selected?`, `interactive?`), `Td`, `TdNum` (tabular, nowrap, right), `RowActions`; and `RowList` / `RowItem`, the phone form (label above value). A thin shell over `ui/table`, not a data grid |
| `FilterBar` | search input with a clear button and a live "N results" line (`aria-live="polite"`), filter slots, reset |
| `UnderlineTabs` | Radix tabs with one moving brass underline (shared `layoutId`), `duration-hec-tab` |
| `Money` | `amount` (number), uses `src/lib/money.ts` formatting unchanged; `tabular-nums whitespace-nowrap`; `tone?: "owed" / "paid"` only with its word. Never animated |
| `ChartFrame` | `title`, `unit`, `period`, `summary` (the sentence a screen reader hears), `legend?`, `empty?`, `children` (the recharts chart), plus `chartTheme()` returning the token colours for recharts props |
| `Timeline` | vertical list of dated events: `date`, `title`, `body?`, `tone?`, `action?` |

Existing `src/components/student/nova/ivory.ts` strings stay exported and working; `Surface` is the same recipe.

## 5. Signature motion components: `src/components/fx/`

| Component | Contract |
|---|---|
| `LivingRing` | `value`, `max`, `size`, `label` (spoken), `children` (the figure). Animates from the value it last showed for the same `id` (module memory), not from 0 on every mount; `data` duration; leaf while growing, brass only when `complete` is passed true by the caller |
| `JourneyPath` | `steps: { id, title, caption?, state: "done" / "current" / "next" / "later" }[]`, `orientation: "auto" / "horizontal" / "vertical"`. The connecting ink line draws to the current step once; steps are a list for screen readers |
| `Welcome` | wraps a page header: on the day's first arrival (`useFirstArrival`) the brand mark and the headline lines enter in order within 600 ms; every other visit renders at once. Content is interactive from the first frame |
| `AchievementReveal` | `name`, `description?`, `icon`, `xp?`, `significant?`. Medallion scales in, one light sweep, name fades in; particles only when `significant` and motion is `full`. Lazy-loaded. Dismissed by doing nothing or by a visible Close; focus returns |
| `DataReveal` | reveals its child once when it scrolls into view (clip or opacity), `data` duration; `CountTo` shows a number moving from the previously shown value. `CountTo` must refuse money (dev warning) |
| `TabIndicator`, `Disclosure`, `Pressable` | the shared micro-interactions: moving underline, height reveal by `grid-template-rows`, press compression (`scale(0.98)`, `press` duration) |
| `PageEnter` | one fade and 8 px rise for a page's content, `page` duration, keyed by route; used by `Page` |

## 6. Rules for every portal agent

1. Presentation only. Do not change a query, an rpc call, an edge-function call, a write, a calculation, a permission check, a route, a query-string contract or a localStorage key. If a redesign needs different data, write it in your status file as "needs backend" and build the rest.
2. Use `hec-*` tokens and the primitives above. No raw palette classes, no hex, no `dark:` (tokens carry both themes), no new dependency, no second component system. `node scripts/design-rollout-inventory.mjs` counts raw palette classes; your files must go down, never up.
3. Every screen has four states: loading (shaped skeleton), empty (the right `EmptyState` kind), failed (`ErrorState` with retry where a refetch exists), ready. A failed read never looks like "nothing to show".
4. Never fabricate: no made-up statistic, comparison, trend, score or success. Success is shown only after the server answered. Money figures are displayed as given and never animated.
5. Names are never truncated. Status is never colour alone. Every pressable thing is 44 px and has a visible focus ring.
6. Phone first (375 px), then 768, 1024, 1280, 1440. No horizontal scroll; a table becomes `RowList` below `sm`.
7. English first with Vietnamese beneath where the page already does it (`Bi`, `useCopy`); new student / family strings go in `src/lib/copy/` with a Vietnamese draft and are listed for review, never hard-coded twice.
8. AI-made text is labelled as a draft or as approved by a teacher, exactly as the data says. Per-child speaking seconds stay teacher / admin only.
9. Do not touch: `src/components/leaderboard/**` (display boards), `public/reception-tv/**`, `supabase/**`, `scripts/**`, `src/integrations/**`, `src/content/lessonDecks/**`, `package.json`, lockfiles, `AGENTS.md`, and any file outside your package's list.
10. On this machine agents do NOT run `tsc`, `vite`, test suites or dev servers (shared 16 GB PC). Write conservative, typed code, re-read every file you edit, commit after every file. The lead type-checks, renders and reviews the combined code.
