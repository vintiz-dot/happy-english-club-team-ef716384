# Project Aurelia - the motion system (v1)

Thread 03, 29 Nov 2026. Builds on `docs/DESIGN_SYSTEM.md` s.9 and s.9b (the floor and the Signature tier) and `docs/project-aurelia/DESIGN_CONTRACT.md` s.3 and s.5 (the tokens and the components). Nothing here changes an existing component; the new pieces live beside the old ones in `src/components/fx/`.

The bar: motion that feels precise, quick and purposeful. Never decoration.

## 1. The purpose test

Before adding any motion, name which of these four it does. If it does none, it does not ship.

| Purpose | Example |
|---|---|
| Confirm an interaction | a button compresses on press; the tab underline moves to the tab you chose |
| Explain a change | the ring grows from last week's figure to this week's; a disclosure opens where you tapped |
| Guide attention | a chart opens as it scrolls into view; a page's headline arrives in reading order once a day |
| Celebrate a genuine achievement | a level reached, a unit finished, as the server recorded it |

"It looks nice" is not a purpose. A celebration of something that did not happen (a made-up streak, a score the server has not confirmed) is forbidden by contract rule 4.

## 2. The four levels

| Level | Scale | Duration | Components |
|---|---|---|---|
| Micro | one control | press 100, hover 140, menu 180 ms | `Pressable` / `pressClass`, hover and focus colour |
| Component | one part of a screen | tab 200, overlay 280 ms | `TabIndicator`, `Disclosure`, dialogs and sheets |
| Narrative | a page or a set of figures | page 320, data 560 ms | `Welcome`, `DataReveal`, `CountTo`, `LivingRing`, `JourneyPath`, `PageEnter` (contract s.5; not built in Thread 03) |
| Signature | a moment | celebrate 900 ms | `AchievementReveal` (and the existing `Seal`) |

At most one signature moment per screen visit (`src/lib/momentGate.ts`). A narrative effect plays once and is then simply there.

## 3. Timing and easing

`motionDur` in `src/components/fx/motion.ts` (seconds), mirrored by the `--hec-motion-*` CSS tokens Thread 02 adds:

| Name | Seconds | CSS token | Use |
|---|---|---|---|
| `press` | 0.10 | `--hec-motion-press` | button compression, checkbox |
| `hover` | 0.14 | `--hec-motion-hover` | hover, focus, colour |
| `menu` | 0.18 | `--hec-motion-menu` | tooltip, menu, popover |
| `tab` | 0.20 | `--hec-motion-tab` | tab indicator, accordion |
| `overlay` | 0.28 | `--hec-motion-overlay` | dialog, drawer, sheet |
| `page` | 0.32 | `--hec-motion-page` | page entrance |
| `data` | 0.56 | `--hec-motion-data` | chart and ring reveal |
| `celebrate` | 0.90 | `--hec-motion-celebrate` | achievement |

The older `dur` object (0.14 / 0.24 / 0.42 / 0.7 / 1.2) stays for the components that use it today. New code uses `motionDur`.

Easing, from `motion.ts` only:

- `ease` `[0.22, 1, 0.36, 1]`: entering and responding (fast start, soft landing).
- `easeDraw` `[0.65, 0, 0.35, 1]`: ink along a path (rings, lines, ticks), and things moving from one place to another.
- Springs: `snappy` (tab marker, toggle), `soft` (paper settling, layout), `reward` (visible overshoot: student achievements only). Never write a spring inline.

## 4. Character per portal

The same tokens, different amounts.

| Portal | Character | Allowed |
|---|---|---|
| Admin | precise, subtle | micro and component levels; `DataReveal` on reports; no `celebrate`, no particles |
| Teacher | immediate | nothing above `tab` on a repeated task (marking, points, attendance); `Welcome` once a day on the home only |
| Family | warm, narrative | `Welcome`, `LivingRing`, `JourneyPath`, `DataReveal` with `data`; no particles |
| Student | expressive | everything, including `AchievementReveal`, `celebrate` and the `reward` spring |
| Finance, reception | restrained | micro and component only; nothing animates a money figure, ever |
| Lesson Intelligence | informative | the playhead and real levels move; nothing decorative |

## 5. Motion level and reduced motion

`useMotionLevel()` answers `"full" | "calm" | "off"`. A device that asks for reduced motion is always `"off"`. Every component below reads it.

| Component | full | calm | off |
|---|---|---|---|
| `LivingRing` | draws from the remembered value over `data` | same (a draw is Ink, calm keeps it) | final ring at once |
| `JourneyPath` | line draws segment by segment; new ticks draw; current ring breathes while it holds a loop slot | line and ticks draw; no breath | final path at once |
| `Welcome` | mark fades and settles from 0.96, lines rise 8 px in order, within 600 ms | mark and lines fade together, no rise, no order | at once |
| `AchievementReveal` | medallion on the reward spring, one light sweep, name after it, particles when `significant` | everything fades in together; no overshoot, sweep or particles | finished card at once |
| `DataReveal` | opacity + clip-path from the bottom or left, over `data` | opacity only | shown at once |
| `CountTo` | counts from the last shown value over `data` | counts | figure at once |
| `TabIndicator` | line moves on `snappy` | moves | jumps |
| `UnderlineTabs` (Aurelia's tab strip, since checkpoint 9) | the brass line slides from the old tab: a FLIP with the Web Animations API (`translateX` + `scaleX` from the old tab's place and width), `tab` (200 ms), `cubic-bezier(0.22, 1, 0.36, 1)`; no framer-motion, so the sign-in path stays free of it | slides the same (only Off stills it) | jumps (motion level Off, and always on a device asking for reduced motion: `useMotionLocked`) |
| Sign-in's form switch (`Auth.tsx`: sign in / create account / forgot password) | the heading and the form fade in (opacity only) over `tab` (200 ms), `ease-out`, with the Web Animations API; never on the first paint, only when the person switches | same | at once |
| `Disclosure` | height and opacity over `tab` | same | at once (also under OS reduced motion) |
| Toasts (sonner, `ui/sonner.tsx`; the timing in `src/index.css`) | arrive and leave over `tab` (200 ms): transform and opacity; the height of the stack changes at once | same | at once (the app's Off and the device's request) |
| Ivory dialogs and alert dialogs (`animate-hec-in` / `-out`) | enter over `overlay` (280 ms), leave over `menu` (180 ms) | same | at once |
| `Pressable` | scale 0.98 over `press` | same | no scale |

Off never hides information: every state an animation shows is also in text (an `aria-label`, an sr-only word, or the visible figure).

The app's own Off reaches CSS too (C9): `html[data-hec-motion="off"]` sets every `--hec-motion-*` duration to 0.01 ms, so a `duration-hec-*` transition (a chevron's turn) is instant, and stops anything `animate-spin` (a retry's icon), as the skeleton's pulse already stopped. It also sets, on every element and its `::before` / `::after` (`html[data-hec-motion="off"] *`), `animation-duration` and `transition-duration` to 0.01 ms and `animation-iteration-count` to 1, so a CSS keyframe entrance (a dialog's, a toast's) and the shell's colour transitions land at once, as the device's reduced-motion request does; and the default button's press (`active:scale-[0.98]`) and hover scale stop at Off (`ui/button.tsx`). All in `src/index.css` unless named. JS-driven motion reads `useMotionLevel()` itself.

## 6. Performance rules

- Animate `transform`, `opacity`, `clip-path`, and SVG `pathLength` / `stroke-dashoffset` only. The one exception is `Disclosure`'s `grid-template-rows`, named in the contract, done in CSS.
- At most two loops on a screen, each through `useLoopSlot` (it pauses off screen and in a hidden tab). In this kit only `JourneyPath`'s current node loops, and only with a slot.
- Nothing replays on a re-render, and nothing replays on a re-mount with unchanged data: `LivingRing`, `JourneyPath`, `DataReveal` and `CountTo` remember per `id` for the page load (module memory; nothing is written to storage, and no name is ever a key). `Welcome` remembers per day through `useFirstArrival`.
- Every timer, observer and animation frame is cleaned up on unmount.
- No entrance sets `pointer-events: none`, and nothing delays or hides the page's content.
- Lists longer than 30 rows: no per-row entrance and no layout animation.
- `AchievementReveal` is lazy-loaded and is not exported from `src/components/fx/index.ts`, so it never enters the main bundle.
- framer-motion 12 is the only motion library. Do not add another. The browser's own Web Animations API (`element.animate`) is allowed where framer-motion would put the library on a path that must stay light: the `UnderlineTabs` line and sign-in's form switch (both on the sign-in path). It uses the same tokens (`dur.tab`, the house easing), reads `useMotionLevel()` and never runs at Off.

## 7. Anti-patterns

- Counting a money figure. `CountTo` has no money kind and warns in development when its output looks like money (₫, VND, a standalone đ). Money is rendered with `Money`, plainly.
- Counting from zero on every visit. The only sanctioned count from zero is `AchievementReveal`'s xp.
- Brass on a ring because it "looks finished": `LivingRing` is Brass only when the caller passes `complete`.
- A ring or path with no words: pass `label`; the state must be in text.
- Particles on staff, family, finance or reception screens.
- Looping anything without `useLoopSlot`; a third loop on a screen.
- Bounce, shake, spin, parallax, blur, glass, gradients as decoration, coloured glows.
- An entrance on a teacher's repeated task, or anything longer than `tab` there.
- Hiding the page until an animation finishes.
- Truncating a step title or a name to make an animation fit.

## 8. Components

Import from `@/components/fx` (the index) or each file directly. `AchievementReveal` only through `lazy()`.

### LivingRing (`src/components/fx/LivingRing.tsx`)

A progress ring that remembers the last fraction it showed per `id`.

Use for: a figure out of a target the person cares about (lessons this week, words this unit). Do not use for: money, a figure with no meaningful maximum, a loading spinner, rows of a long list.

| Prop | Type | Notes |
|---|---|---|
| `value`, `max` | number | the caller's figures |
| `id` | string? | remembers across mounts; pass one |
| `size` | number | 48 to 200 px, default 96; the stroke scales (4 px at 48, 8 px at 96, at most 14) |
| `strokeWidth` | number? | override |
| `complete` | boolean? | Brass when true; Leaf otherwise |
| `label` | string? | spoken; default "value of max" |
| `children` | ReactNode | the figure, centred |

```tsx
<LivingRing id={`week-${studentId}`} value={attended} max={planned} size={120}
  complete={attended >= planned} label={`${attended} of ${planned} lessons this week`}>
  <span className="text-hec-h2 font-medium">{attended}/{planned}</span>
</LivingRing>
```

`forgetRing(id?)` clears the memory (previews, tests).

### JourneyPath (`src/components/fx/JourneyPath.tsx`)

An ordered list of steps with one ink line that draws to the current step.

Use for: a unit's lessons, an onboarding, a level ladder (five to eight steps). Do not use for: a timeline of dated events (use `Timeline`), more than about ten steps, navigation.

| Prop | Type | Notes |
|---|---|---|
| `steps` | `{ id, title, caption?, state: "done" \| "current" \| "next" \| "later" }[]` | titles wrap, never truncated |
| `orientation` | `"auto" \| "horizontal" \| "vertical"` | auto: vertical below `sm`, horizontal from `sm` (CSS only) |
| `id` | string? | remembers how far it drew; advancing a step draws only the new segment |
| `label` | string? | the list's name |
| `stateWords` | partial record | screen-reader words per state (default "Done", "Current step", "Next", "Later"); pass Vietnamese where the page is bilingual |

```tsx
<JourneyPath id={`unit-${unitId}`} label="Unit 4" steps={lessons.map((l) => ({
  id: l.id, title: l.title, caption: l.date, state: l.state,
}))} />
```

### Welcome (`src/components/fx/Welcome.tsx`)

The day's first arrival on a landing page's header.

Use for: the home of each portal, once. Do not use for: inner pages, dialogs, a teacher's working screens, anything shown many times a day.

| Prop | Type | Notes |
|---|---|---|
| `scope` | string | the page, for the once-a-day record |
| `userId` | string \| null | per person and device |
| `mark` | ReactNode? | brand mark; decorative (`alt=""`) |
| `lines` | ReactNode[] | the headline, read as one heading |
| `as` | `"h1" \| "h2"` | default h1 |
| `headingClassName` | string? | default display serif |
| `children` | ReactNode | never delayed |

```tsx
<Welcome scope="family-home" userId={user?.id} mark={<img src="/logo.svg" alt="" className="h-10" />}
  lines={[greeting, firstName]}>
  <p className="text-hec-body text-hec-ink-soft">{summary}</p>
</Welcome>
```

### AchievementReveal (`src/components/fx/AchievementReveal.tsx`, default export)

A modal medallion for a genuine achievement.

Use for: a level reached, a unit finished, a badge the server awarded; student portal only. Do not use for: confirming a save (use `Seal`), anything on staff or family screens, a second moment in the same visit (ask `claimMoment` first).

| Prop | Type | Notes |
|---|---|---|
| `open`, `onClose` | boolean, () => void | the caller owns open |
| `name` | ReactNode | the title, display serif |
| `description` | ReactNode? | |
| `icon` | ReactNode | inside the medallion, brass |
| `xp` | number? | already awarded by the server; counts from 0 |
| `significant` | boolean? | particles at full |
| `dismissAfter` | number? | seconds; closes by doing nothing |
| `closeLabel` | string? | default "Close" |
| `formatXp` | (n) => string | default "+120 XP" |

```tsx
const AchievementReveal = lazy(() => import("@/components/fx/AchievementReveal"));
// ...
<Suspense fallback={null}>
  {shown && <AchievementReveal open onClose={close} name="Level 5 reached" icon={<Trophy className="h-10 w-10" aria-hidden />}
    xp={award.xp} significant />}
</Suspense>
```

Closes with the visible 44 px Close, Escape or a tap outside; focus returns to where it was. It plays no sound.

### DataReveal and CountTo (`src/components/fx/DataReveal.tsx`)

`DataReveal` opens a block once when 30 % of it is in view.

Use for: a chart, a stat row or a report section below the fold. Do not use for: anything above the fold on load (it is already in view: no point), table rows, money.

| Prop | Type | Notes |
|---|---|---|
| `from` | `"bottom" \| "left"` | default bottom |
| `id` | string? | remembers for the page load |
| `children`, `className` | | |

`CountTo` moves a figure from the value it last showed.

Use for: points, counts, percentages, minutes that changed. Do not use for: money (there is no money kind), a figure that is shown for the first time (it is simply there unless `from` is given).

| Prop | Type | Notes |
|---|---|---|
| `value` | number | |
| `kind` | `"count" \| "points" \| "percent" \| "duration"` | required; duration defaults to minutes |
| `id` | string? | remembers across mounts |
| `from` | number? | first-mount start when nothing is remembered |
| `format` | (n) => string | |
| `duration` | number? | seconds, default `motionDur.data` |

```tsx
<DataReveal id="term-attendance">
  <ChartFrame ...>...</ChartFrame>
</DataReveal>
<CountTo id={`points-${studentId}`} kind="points" value={points} />
```

A screen reader hears only the final figure.

### TabIndicator (`src/components/fx/TabIndicator.tsx`)

One 2 px brass line that moves between the tabs of a row.

Use for: underline tabs (`UnderlineTabs` uses it). Do not use for: segmented controls with a filled thumb, two rows sharing one `layoutId`.

Props: `layoutId` (one per row), `active`, `className`. Put it inside every tab (a `relative` element).

```tsx
<button role="tab" aria-selected={on} className="relative min-h-hec-target px-4">
  {label}<TabIndicator layoutId="report-tabs" active={on} />
</button>
```

### Disclosure (`src/components/fx/Disclosure.tsx`)

A height reveal by `grid-template-rows` that keeps its content in the DOM (inert and aria-hidden while closed).

Use for: "Show details", an FAQ answer, an accordion panel. Do not use for: content that must be found by the page's Ctrl+F while closed, dialogs, long lists that should virtualise.

Props: `open`, `id` (for the trigger's `aria-controls`), `className`, `contentClassName`, `children`.

```tsx
<button aria-expanded={open} aria-controls="lesson-notes" onClick={toggle}>Notes</button>
<Disclosure id="lesson-notes" open={open}>{notes}</Disclosure>
```

### Pressable and pressClass (`src/components/fx/Pressable.tsx`)

Press compression, `scale(0.98)` over 100 ms.

Use for: buttons and small pressable rows. Do not use for: cards with a lifting shadow (use PaperPress's `pressable`), money figures, drag handles.

```tsx
<button className={cn(BUTTON_SECONDARY, pressClass)}>Save</button>
<Pressable onClick={save}>Save</Pressable>
<Pressable asChild><a href="/report">Open report</a></Pressable>
```

## 9. Showcase

`preview/visual-ux/AureliaMotionPage.tsx` shows every component on made-up data with a motion-level switch, replay buttons, and controls that change values (the ring and CountTo move from the previous value; the journey advances a step).
