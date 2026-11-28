# Accessibility report

Target: WCAG 2.2 AA. This report separates what was measured, what was judged by a reviewer from code and screenshots, and what nobody has done. It does not claim conformance: no screen reader, no keyboard-only pass by a person and no real device has been used on this branch.

## 1. Measured

### 1.1 Colour contrast of the design tokens

`node scripts/design-tokens-check.mjs` (run by the design-system builder after its changes): PASS, 80 text-on-surface pairs in each of the two themes (the baseline was 70; the ten added pairs are the chart colours). This checks token pairs, not every place a token is used.

### 1.2 Automated page check (30 Nov 2026, the lead)

A script run in the built-in browser against the preview (real pages, made-up data). For every visible interactive element (links, buttons, inputs, selects, tabs, radios, checkboxes, switches) it works out an accessible name the way a browser does (aria-labelledby, aria-label, a `<label>`, text, an image's alt, title) and measures its box; it also counts images without `alt`, `h1`s, skipped heading levels, a `main` landmark, the page language and sideways overflow. It cannot judge whether a name is a good one, focus order, announcements, or contrast in place.

Desktop width (1024 px), 18 screens:

| Screen | Interactive | No name | Under 24 px | 24-43 px | No alt | h1 | Skipped heading | Sideways scroll |
|---|---|---|---|---|---|---|---|---|
| Sign-in | 10 | 0 | 0 | 0 | 0 | 1 | 0 | no |
| Claim access | 7 | 0 | 0 | 0 | 0 | 1 | 0 | no |
| Admin home | 62 | 0 | 0 (*) | 0 | 0 | 1 | 0 | no |
| Students list | 70 | 0 | 6 (name links in rows) | 1 | 0 | 1 | 0 | no |
| Student profile | 87 | 1 (a text field) | 5 (text links) | 7 (period buttons, a switch) | 0 | 1 | 0 | no |
| Class workspace | 70 | 0 | 0 (*) | 0 | 0 | 1 | 0 | no |
| Finance > Tuition | 79 | 0 | 0 (*) | 1 (a tab) | 0 | 1 | 0 | no |
| Payroll | 54 | 0 | 0 (*) | 0 | 0 | 1 | 0 | no |
| Reports > Checks | 67 | 0 | 0 (*) | 0 | 0 | 1 | 0 | no |
| Teacher home | 60 | 0 | 0 (*) | 5 (a switch, calendar lessons) | 0 | 1 | 0 | no |
| Attendance page | 46 | 0 | 0 (*) | 2 (calendar lessons) | 0 | 1 | 0 | no |
| Register sheet | 35 | 0 | 0 | 0 | 0 | 0 (a sheet over a page) | 0 | no |
| Grading list | 35 | 0 | 0 (*) | 0 | 0 | 1 | 1 | no |
| Lesson report | 110 | 0 | 6 ("Include this child" tick boxes among them) | 1 | 0 | 1 | 0 | no |
| Family home | 16 | 0 | 0 | 0 | 0 | 1 | 0 | no |
| Family tuition | 12 | 0 | 0 | 0 | 0 | 1 | 0 | no |
| Student home (teen) | 19 | 0 | 0 | 0 | 0 | 1 | 0 | no |

(*) One element under 24 px was reported on these pages: the breadcrumb's current-page marker, which is `aria-disabled` text and not a target. It is not counted.

Phone width (375 px), valid results for three screens (the machine was under load and five other screens had not finished loading when measured; they are to be rerun):

| Screen | Interactive | No name | Under 24 px | 24-43 px | Sideways scroll |
|---|---|---|---|---|---|
| Sign-in | 10 | 0 | 0 | 0 | no |
| Students list | 24 | 0 | 5 (name links in rows) | 0 | no |
| Student homework | 34 | 1 (the close button of a notification) | 0 | 1 (the same button) | no |

Fixed from this check: the notification close button now has a name (`src/components/ui/toast.tsx`).

Open from this check:

- Name links in the admin directory rows are about 20 px high. WCAG 2.2 AA asks 24 px (2.5.8) unless the target is in a sentence; the house rule is 44 px. The whole row should be the target, or the link given the row's height.
- "Include this child" tick boxes in the lesson report editor are under 24 px with no larger hit area.
- One text field on the student profile has no accessible name.
- The grading list skips one heading level.
- Period buttons and one switch on the student profile, and calendar lessons, are between 24 and 43 px: inside WCAG's minimum, under the house rule.

## 2. Judged by independent reviewers (from code and screenshots)

Every review in `reviews/` rates Accessibility 0 to 5 with evidence. As they stand:

| Area (latest review filed) | Accessibility rating per interface (0-5) |
|---|---|
| Admin home, admin navigation (R3) | 4, 4 |
| Family home, portrait, navigation (R3) | 4, 4, 4 |
| Student home (two band pairs), journey, navigation (R3) | 4, 4, 4, 4 |
| Teacher home, attendance page, register, navigation (R3) | 4, 4, 4, 4 |
| Sign-in, reset and claim, system screens (R1) | 3, 3, 4 |
| Family statement, finance lists, payment dialogs (R1) | 4, 4, 4 |
| Admin directories, profiles, class workspace, schedule (R1) | 3, 3, 3, 3 |
| Account and data, reception, automation, teaching tools, shell items (R1) | 4, 4, 4, 3, 3 |
| Teacher assignments, class page, materials (R1) | 4, 4, 4 |
| Student homework, defend / record / vocabulary, lessons, work and the rest, not in a class (R1) | 3, 4, 4, 3, 4 |
| Lesson workspace, reports list, voice administration (R1) | 4, 4, 4 |

The areas rated at R1 have had a corrective round since; their re-reviews were running when this was written. Payroll and reports were rated in words in their R1 file (`reviews/R1-FINANCE-PAYROLL-REPORTS.md`).

What the reviews confirmed in code, across areas: status is never colour alone (a word and an icon beside every tone); `role="alert"` on failures and a polite live region for the register's announcements; `aria-current` on the current menu entry and on the playing transcript line; tables have a row-list twin on phones; charts have a text or table equivalent; dialogs return focus; the register can be marked from the keyboard (1 / 2 / 3, arrows).

What the reviews found and is open or just corrected: see each review's findings. Recurring kinds: a tab panel that was itself a tab stop (sign-in, fixed), tab triggers with no accessible name below `sm` (student analytics, fixed in round 2), keys taken from a range input by the transcript player (open).

## 3. Motion

`prefers-reduced-motion` and the app's own motion level (full / calm / off) are honoured by the motion tokens and the `fx` components by construction (`MOTION_SYSTEM.md`); reviewers checked each animated component's code for a reduced path. Nobody has watched the motion in a browser: every screenshot forces reduced motion.

## 4. Not done

- No screen reader (NVDA, VoiceOver, TalkBack) on any page.
- No keyboard-only pass by a person through any workflow.
- No real phone, no Zalo or Facebook in-app browser.
- No zoom to 200 % or text-spacing check.
- No contrast check of text in place (only token pairs).
- The automated check covers 18 of the roughly 220 pages, in their loaded state only: no dialogs, menus, error or empty states.
- Vietnamese lines carry `lang="vi"` where they go through the bilingual components (45 files use it); a Vietnamese string written straight into a page may not. Not audited page by page.
