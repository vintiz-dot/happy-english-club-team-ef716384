# Project Aurelia - design system reference

The contract is `DESIGN_CONTRACT.md` (this folder). This file is the working reference for portal agents: every token Aurelia adds, the type scale, and how to use each primitive in `src/components/aurelia/`. Everything in `docs/DESIGN_SYSTEM.md` (Ivory) still holds; read its sections 13-16 (names, money, recipes, do/don't) before building a screen.

Sources of truth: `src/index.css` (the block headed "Project Aurelia additions", at the end of the file), `tailwind.config.ts`, and `node scripts/design-tokens-check.mjs`, which checks both and fails on drift. If this page and the CSS disagree, the CSS is right.

Everything resolves only inside `data-hec-theme="ivory"`. A preview of every primitive: `preview/visual-ux/AureliaKitPage.tsx`.

## 1. Tokens added

### Type

| Token | Value | Tailwind | Use |
|---|---|---|---|
| `--hec-font-display` | `"Newsreader", "Newsreader Fallback", ui-serif, "Palatino Linotype", "Noto Serif", "Times New Roman", serif` | `font-display` | page titles, greetings, milestones, parent-facing story headings |
| `--hec-text-hero` / `--hec-leading-hero` | `clamp(2.25rem, 1.55rem + 3vw, 3.5rem)` / 1.12, tracking -0.015em | `text-hec-hero` | one per landing page at most; serif |
| `--hec-text-figure` / `--hec-leading-figure` | `clamp(1.75rem, 1.5rem + 1vw, 2.25rem)` / 1.15 | `text-hec-figure` | key numbers; SANS, `tabular-nums` |

**Newsreader** is self-hosted from `public/fonts/newsreader/` (variable weight 200-800, normal and italic, subsets latin, latin-ext, vietnamese; SIL OFL 1.1 in `OFL.txt`; about 217 kB for all six files, and a page downloads only the subsets and styles it draws). The vietnamese subset carries U+0102-0103, U+0110-0111, U+01A0-01A1, U+01AF-01B0, U+1EA0-1EF9 and U+20AB, so "Nguyễn" is set in one face. Until it arrives, `"Newsreader Fallback"` (local Georgia, else Times New Roman) stands in with `size-adjust: 97.7%`, `ascent-override: 75.2%`, `descent-override: 27.1%`, `line-gap-override: 0%`, measured from the font tables, so the swap barely moves a line. Weights: use `font-medium` (500) for serif headings; `font-bold` in the young scale. Italic exists for a quotation or a story line, not for emphasis in UI.

### Chart colours (both themes, checked 3:1 on `surface` and `raised`, and at least 5 L* apart)

| Token | Series | Light | Dark | Tailwind |
|---|---|---|---|---|
| `--hec-chart-1` | ink blue | `220 52% 26%` #203765 | `214 66% 80%` #AAC8EE | `hec-chart-1` |
| `--hec-chart-2` | brass | `39 54% 39%` #99742E | `40 54% 62%` #D2B06A | `hec-chart-2` |
| `--hec-chart-3` | leaf | `102 42% 23%` #315322 | `92 36% 50%` #7CAD52 | `hec-chart-3` |
| `--hec-chart-4` | clay | `14 48% 42%` #9F5038 | `14 50% 56%` #C77157 | `hec-chart-4` |
| `--hec-chart-5` | slate | `212 14% 56%` #7F8E9F | `215 14% 47%` #677589 | `hec-chart-5` |
| `--hec-chart-grid` | = `line` | | | `hec-chart-grid` |
| `--hec-chart-axis` | = `ink-faint` | | | `hec-chart-axis` |
| `--hec-chart-track` | = `sunken` | | | `hec-chart-track` |

Greyscale L*: light 24 / 51 / 32 / 43 / 58, dark 80 / 73 / 66 / 57 / 49. Series are categories, not states: leaf in a chart is "the third series", not "good". Use them in order; with two series, 1 and 4 (ink blue and clay) separate best. Hex values here are for reading only; code writes `hsl(var(--hec-chart-1))` (or `chartTheme()`).

### Motion (zeroed under reduced motion; mirrored in `src/components/fx/motion.ts` by Thread 03)

| Token | Value | Tailwind | Use |
|---|---|---|---|
| `--hec-motion-press` | 100 ms | `duration-hec-press` | button compression, checkbox |
| `--hec-motion-hover` | 140 ms | `duration-hec-hover` | hover, focus, colour |
| `--hec-motion-menu` | 180 ms | `duration-hec-menu` | tooltip, menu, popover |
| `--hec-motion-tab` | 200 ms | `duration-hec-tab` | tab indicator, accordion |
| `--hec-motion-overlay` | 280 ms | `duration-hec-overlay` | dialog, drawer, sheet |
| `--hec-motion-page` | 320 ms | `duration-hec-page` | page entrance |
| `--hec-motion-data` | 560 ms | `duration-hec-data` | chart and ring reveal |
| `--hec-motion-celebrate` | 900 ms | `duration-hec-celebrate` | achievement (student only) |

Utility classes: `.hec-page-enter` (fade + 8 px rise, `page` duration, once on mount; off when `data-hec-motion="off"` or reduced motion) and `.hec-skeleton` (slow opacity pulse; still under the same two conditions).

## 2. Type scale at a glance

| Class | Family | Size | Use |
|---|---|---|---|
| `text-hec-hero` | serif 500 | 36-56 px / 1.12 | one landing headline |
| `text-hec-display` | serif 500 | 28-40 px / 1.25 | page title (`PageHeader` default) |
| `text-hec-h1` | serif 500 | 24 px / 1.3 | `Section` title (size "lg") |
| `text-hec-h2` | serif 500 | 20 px / 1.35 | card, chart and aside titles |
| `text-hec-figure` | sans 600, tabular | 28-36 px / 1.15 | `Stat` values, a total |
| `text-hec-h3` | sans 600 | 17 px / 1.4 | sub-heading |
| `text-hec-body` | sans 400 | 16 px / 1.6 | sentences, inputs |
| `text-hec-small` | sans 400 | 14 px / 1.55 | secondary lines, table cells |
| `text-hec-caption` | sans 500 | 13 px / 1.5 | labels, badges. Nothing smaller |

Spacing stays on 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64.

## 3. Primitives

All are in `@/components/aurelia`, take `className`, forward a ref to their root element where there is one, and never fetch. Shared exports: `FOCUS` (the focus ring), `NAME` (the never-truncate name classes), `EYEBROW`, `TextLink`.

### Page
The frame: centred, `variant` sets the width (`reading` 48rem, `workspace` 72rem, default, `wide` 90rem, `full`), gutters `px-4 sm:px-6 lg:px-8`, rhythm `space-y-8 lg:space-y-12`, and the one entrance (`enter`, default on). Renders a `div` (the shell owns `<main>`). Give it a `key` to replay the entrance per route.
```tsx
<Page variant="workspace">
  <PageHeader title="Homework" />
  <Section title="This week">...</Section>
</Page>
```

### PageHeader
`eyebrow`, `title` (serif, `size="display" | "hero"`), `description`, `meta`, `actions`, `breadcrumb`, `as` (default h1). On a phone the actions wrap under the title, each full width, primary first. No card.
```tsx
<PageHeader
  breadcrumb={[{ label: "Finance", to: "/admin?tab=finance" }, { label: "November 2026" }]}
  eyebrow="Finance" title="Tuition, November 2026"
  description="Every bill for the month, as calculate-tuition saved it."
  meta={<span>128 children</span>}
  actions={<button className={BUTTON_PRIMARY}>Record a payment</button>}
/>
```

### Section
A titled part of a page: a hairline above and space, no box. `title`, `description`, `action` (one `TextLink`), `as` (default h2), `size` ("lg" 24 px, "md" 20 px for asides), `divided` (turn off for the first section under the header).
```tsx
<Section title="Bills" action={<TextLink to="/admin?tab=tuition" arrow>Open Tuition</TextLink>}>...</Section>
```

### Surface, SurfaceLink, surfaceClass()
The one card recipe. `tone`: `plain` (the Ivory CARD), `raised` (lifted summary), `sunken` (a well), `honey` (young scale only), `quiet` (hairline only). `padding`: none / sm / md (default) / lg. `interactive` adds a hover lift by fading a pseudo-element's shadow and the focus ring; use `as="button"` with it, or `SurfaceLink` (`to` / `href`) when the whole card navigates.
```tsx
<SurfaceLink to="/student/homework"><p className="font-display text-hec-h2">Unit 5 reading log</p></SurfaceLink>
```

### Split
Two columns from `lg` (`ratio` "8-4" default or "7-5"), one below. `phoneOrder` is required ("main-first" / "aside-first"); the DOM follows it and desktop placement is by grid column, so focus order matches what a phone shows. `stickyAside` keeps the aside in view; `asideLabel` names it.
```tsx
<Split phoneOrder="main-first" asideLabel="This family" main={<Bills />} aside={<FamilyTotal />} />
```

### Stat, StatRow
Inline figures, not big cards. `label`, `value` (already formatted: a count or `<Money />`), `unit`, `period`, `comparison` (a sentence with its direction word) + `direction` (an ink arrow, never green or red), `hint`, `action` ({ label, to | href | onClick }). `StatRow` is a `<dl>` with a hairline over each figure; `columns` 2 / 3 / 4, `phoneColumns` 1 / 2 (use 1 for money).
```tsx
<StatRow phoneColumns={1}>
  <Stat label="Billed" value={<Money amount={182450000} />} period="November" comparison="Up 3.200.000 ₫ on October" direction="up" />
</StatRow>
```
Never invent a comparison: leave it out when the data has none.

### StatusBadge
`tone` neutral / success / warn / danger / brass, always icon + word. A label, not a button. Brass is a level or reward, never a warning.
```tsx
<StatusBadge tone="danger">Overdue</StatusBadge>
```

### EmptyState
`kind`: `none` (nothing yet), `filtered` (a search matched nothing), `processing` (being prepared; `role="status"`), `forbidden`, `failed` (when there is no retry; otherwise `ErrorState`). Each has its icon and default words; override `title` / `body`, add one `action`. `compact` for inside charts and small panels.
```tsx
<EmptyState kind="filtered" title="No bill matches" action={<button onClick={clear}>Clear the search</button>} />
```

### ErrorState
`role="alert"`, a danger panel with an icon and words, `onRetry` + `retrying` (label becomes "Trying again…", button disabled). Never a stack trace.
```tsx
<ErrorState title="The register could not be loaded" body="Nothing was changed." onRetry={refetch} retrying={isFetching} />
```

### SkeletonText, SkeletonRows, SkeletonCard
Shaped like the content (a paragraph, list rows with optional avatar and figure, a card with optional figure). One `role="status"` with a spoken `label` each; a slow opacity pulse, still under reduced motion.
```tsx
{isLoading ? <SkeletonRows rows={6} avatar label="Loading the register" /> : <Register />}
```

### Table, Thead, Tbody, Th, Tr, Td, TdNum, RowActions; RowList, RowItem
A thin shell over `ui/table`. `Table` (`caption` for screen readers) clips without scrolling, so `Thead` is sticky on the page. `Th`: `numeric`, `sortable` + `sort` + `onSort` (a 44 px button, `aria-sort` on the cell). `Tr`: `selected`, `interactive`. `TdNum`: right, tabular, nowrap. Below `sm` render `RowList` / `RowItem` instead (title, description, leading, trailing, `fields` with the label above the value, `actions`, and `to` / `href` to make the whole row one link).
```tsx
<div className="hidden sm:block">
  <Table caption="Bills for November">
    <Thead><tr><Th sortable sort={sort} onSort={toggle}>Child</Th><Th numeric>Billed</Th></tr></Thead>
    <Tbody>{rows.map((r) => <Tr key={r.id}><Td>{r.name}</Td><TdNum><Money amount={r.billed} /></TdNum></Tr>)}</Tbody>
  </Table>
</div>
<RowList className="sm:hidden">{rows.map((r) => <RowItem key={r.id} title={r.name} fields={[{ label: "Billed", value: <Money amount={r.billed} />, numeric: true }]} />)}</RowList>
```

### FilterBar
A labelled search field with a clear button, filter slots (`children`), `onReset` (show it only when something is filtered) and a live result line (`resultCount`, `aria-live="polite"`; leave undefined while loading). The screen filters its own rows.
```tsx
<FilterBar query={q} onQueryChange={setQ} placeholder="Name or class" resultCount={rows.length} onReset={q ? () => setQ("") : undefined} />
```

### UnderlineTabs, UnderlineTabsContent
Radix tabs with one brass underline that moves (`layoutId`, the `snappy` spring) and appears in place under reduced motion or motion "off". `items` ({ value, label, count?, disabled? }), `label` for the tab list, controlled (`value` + `onValueChange`) or not (`defaultValue`).
```tsx
<UnderlineTabs label="Bill views" items={[{ value: "all", label: "All bills", count: 128 }, { value: "unpaid", label: "Unpaid" }]}>
  <UnderlineTabsContent value="all">...</UnderlineTabsContent>
</UnderlineTabs>
```

### Money
`amount` as the server gave it, formatted by `formatVND` (src/lib/money.ts) unchanged; sans, tabular, nowrap, never animated. `signed` for changes, `fallback` for a missing figure, `tone` "owed" / "paid" only with its word (default "Owed" / "Paid", or `toneLabel`). Size from the parent.
```tsx
<dd className="text-hec-h1 font-semibold"><Money amount={1250000} /></dd>
<Money amount={1250000} tone="owed" toneLabel="Overdue since 5 November" />
```

### ChartFrame, chartTheme()
The frame: `title` (serif), `unit`, `period`, `legend` ({ label, series 1-5, dashed? }), `summary` (required: the sentence a screen reader hears, true to the data), `empty` (+ `emptyTitle`), `height` (240). The drawing is `aria-hidden` and wrapped in a `ResponsiveContainer` for you. `chartTheme()` returns `hsl(var(--hec-*))` strings and prop bundles (`gridProps`, `axisProps`, `tooltipProps`, `animationProps` with the 560 ms `data` duration, off under reduced motion; pass `{ animate: false }` for money).
```tsx
const t = chartTheme();
<ChartFrame title="Present, by week" unit="children" period="Term 1" summary="Present children rose from 112 to 124." legend={[{ label: "Present", series: 1 }]}>
  <BarChart data={weeks}>
    <CartesianGrid {...t.gridProps} /><XAxis dataKey="week" {...t.axisProps} /><YAxis {...t.axisProps} />
    <Tooltip {...t.tooltipProps} /><Bar dataKey="present" fill={t.series[0]} {...t.animationProps} />
  </BarChart>
</ChartFrame>
```

### Timeline, TimelineItem
An `<ol>` of dated events: `date` (formatted) + `dateTime` (ISO, for `<time>`), `title`, `body`, `tone` (marker colour, decoration) + `toneLabel` (the state in words, as a badge), `action` (a spec or a node).
```tsx
<Timeline>
  <TimelineItem date="Tue 17 Nov" dateTime="2026-11-17" title="Lesson cancelled" tone="danger" toneLabel="Cancelled" />
</Timeline>
```

## 4. Do / don't

| Do | Don't |
|---|---|
| Build hierarchy with `PageHeader`, `Section` and space; one hairline between parts | A card around every block; cards inside cards |
| `Split` with an explicit `phoneOrder` at desktop width | One stretched column of identical cards at 1280 px |
| Serif for titles and greetings only | Serif figures, serif table cells, serif buttons |
| `StatRow` of inline figures with their period | Big KPI tiles with coloured backgrounds |
| `Money` for every amount, as given | `toLocaleString`, a count-up, a green discount |
| `EmptyState kind="filtered"` after a search, `ErrorState` after a failed read | "Nothing here" when the read failed |
| `chartTheme()` colours, a `summary` sentence | Hex in a chart, a chart with no words for screen readers |
| `RowList` below `sm` | A table that scrolls sideways on a phone |
| `text-hec-hero` once on a landing page | Hero size on every page |
| Words with every colour (`StatusBadge`, `toneLabel`) | Status by colour alone, brass as a warning |
