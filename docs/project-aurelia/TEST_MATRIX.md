# Test matrix

Only results of commands that were actually run are recorded here. All runs are by the lead on the integration branch, on the owner's shared PC (builders and reviewers run nothing). "Not run" means not run.

## Automated checks

| Check | Command | When | Commit | Result |
|---|---|---|---|---|
| Regression suites, baseline before any change | `node scripts/pgtest/run.mjs` | 29 Nov | a553c4d7 (+ docs) | 31,956 assertions across 129 suites, 0 failed |
| Regression suites on the combined code | `node scripts/pgtest/run.mjs` | 30 Nov, started at 8714200e (every planned package merged) | 8714200e | 32,253 assertions across 131 suites, 0 failed (the two extra suites are `navigation reachability` and `lesson workspace`, added by this project) |
| Unit suites | `node scripts/run-bun-tests.mjs` | 30 Nov, after the run above | 8714200e or later | 286 tests in 19 files, 0 failed |
| Regression suites, run 4 | `node scripts/pgtest/run.mjs` | 30 Nov, started at 849cd873 (second corrective wave merged). The third wave was merged while it ran, so suites after the 80th of 131 read the newer code; the app type-check suite ran before that | 849cd873 .. 8036647b | 32,269 assertions across 131 suites, 0 failed |
| Unit suites, run 4 | `node scripts/run-bun-tests.mjs` | 30 Nov, straight after | 8036647b or later | 286 tests in 19 files, 0 failed |
| Production build | `node node_modules/vite/bin/vite.js build` | 30 Nov | d6a3f30e | built in 1 min 51 s, 6,318 modules, no errors; one new Tailwind warning, since fixed (`PERFORMANCE_REPORT.md`) |
| Production build of the code before this project, for comparison | same command in a temporary checkout | 30 Nov | a553c4d7 | built in 1 min 48 s |
| App type-check | `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` | after every merge batch; last full runs at 849cd873 (second corrective wave) and 8036647b (third wave) | 8036647b | exit 0, no errors. Earlier batches: two errors found and fixed by the lead (TeacherAttendance setter type; DataTab narrowing) |
| Design tokens | `node scripts/design-tokens-check.mjs` | 29 Nov, baseline and by the design-system builder after its changes | a553c4d7; aurelia/design-system | PASS (70 pairs x 2 themes at baseline; 80 pairs x 2 themes with the chart colours) |
| Navigation structure | `node scripts/pgtest/nav-sections.test.mjs` | 30 Nov | 21b3a7aa | 25 passed, 0 failed |
| Breadcrumbs | `node scripts/pgtest/breadcrumbs.test.mjs` | 30 Nov | abcf41e9 | 24 passed, 0 failed (four cases added: a page's own name stands for the id in its address) |
| Navigation reachability (new) | `node scripts/pgtest/navigation-reachability.test.mjs` | 30 Nov | 21b3a7aa | 113 passed, 0 failed |
| Lesson workspace library (new) | `node scripts/pgtest/lesson-workspace.test.mjs` | 30 Nov, by the round-2 builder on its branch, then by the lead on the integration branch | 1661fb52 | 233 passed, 0 failed |
| Voice admin page | `node scripts/pgtest/voice-admin.test.mjs` | 30 Nov, the same | 1661fb52 | 102 passed, 0 failed |
| Sign-up form guard (F-01) | `node scripts/pgtest/signup-form.test.mjs` | 30 Nov | b881ee85 | 4 passed, 0 failed (two patterns updated to the new form structure; same guarantees) |
| Money write paths | `node scripts/pgtest/money-write-paths.test.mjs` | 30 Nov | 50d67321 | 20 passed, 0 failed (one name removed from the pinned list: its only caller was a deleted dead component) |
| **Continuation round C1 (Claude lead, 30 Nov)** | | | | |
| App type-check | `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` | per checkpoint | `097b8e37`, `79bd778a`, `01960fb2`, `c7ddc520` | exit 0 each time (3-7 min) |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 30 Nov, started at `8af2d61e` (checkpoint 3's merges landed while it ran) | `8af2d61e`.. | **33,351 assertions across 145 suites, 0 failed** (69 min). New suites this round: `student homework journey` (29, real migrations), `family child switch`, `register draft` (63), `admin balances` (38), `teacher pages c1` (62) |
| Pure suites per checkpoint | `node scripts/pgtest/<name>.test.mjs` | per checkpoint | as in the ledger entries | all passed (counts in `IMPLEMENTATION_LEDGER.md`, "Aurelia review ready" entries) |
| Design tokens | `node scripts/design-tokens-check.mjs` | per checkpoint | `097b8e37` .. `01960fb2` | PASS, 80 pairs x 2 themes |
| Rollout inventory vs base `0cce513d` | `node scripts/design-rollout-inventory.mjs --json` + per-file comparison | per checkpoint | `01960fb2` | no file rose; palette 726 -> 722, rgb 53 -> 51, `dark:` 207 -> 206, cuts 55 -> 53 |
| eslint on each checkpoint's changed files | `node node_modules/eslint/bin/eslint.js <files>` | per checkpoint | `b3ea044a`, `79bd778a`, `01960fb2` | after two fixes in checkpoint 1, no error but `no-explicit-any`; every other error is in lines older than the round (`git blame`). No whole-repo lint baseline exists |
| Production build | `node node_modules/vite/bin/vite.js build` | per checkpoint | `097b8e37`, `1b55f99c`, `01960fb2`, `c7ddc520` | built, no errors; one CSS warning traced to another session's regex in `src/lib/recorder/larkImport.ts` (fixed by that session in b37387f6) |
| Deployed content checks | `wrangler pages deployment list` + a string the commit added, fetched from the live chunk | per checkpoint | `eb378077`, `1b55f99c`, `01960fb2`, `c7ddc520` | each proven (URLs and strings in the ledger entries) |
| **Round C2 (checkpoint 6)** | | | | |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 30 Nov | `800907af` (every C2 merge) | **33,563 assertions across 147 suites, 0 failed** (83 min) |
| Unit suites | `node scripts/run-bun-tests.mjs` | 30 Nov | `4a3b7027` (after C2-STU, C2-TCH, C2-FAM; BEFORE C2-LI-AUTH, C2-FIN, C2-ADM, which changed no `scripts/*.test.ts` subject) | 287 pass, 0 fail (19 files); to be rerun on the final candidate |
| App type-check | `tsc --noEmit -p tsconfig.app.json` | 30 Nov | `800907af` | exit 0 (one type error after the C2-LI merge, fixed in `70e15eb0`) |
| Production build | `vite build --emptyOutDir` | 30 Nov | `800907af` | built in 2 min 38 s, no warning |
| **Round C3 and the integrated candidate (Aurelia final review ready)** | | | | |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 30 Nov | `e332df72` (first integration) | 33,855 assertions across 152 suites, **1 failed**: `finance and reception navigation` (C3-ADM's Feedback tab label; fixed in `e8139a2c`) |
| The failed suite and its neighbours | `ONLY="finance and reception navigation,reception music,class highlights,reception display" node scripts/pgtest/run.mjs` | 30 Nov | `44a571bb` | 136 assertions, 0 failed |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 30 Nov | `60ace62e` (final candidate) | **33,878 assertions across 152 suites, 0 failed** (30 min 29 s) |
| Unit suites | `node scripts/run-bun-tests.mjs` | 30 Nov | `e332df72`; `60ace62e` | 287 pass, 0 fail (19 files); 287 pass, 0 fail |
| App type-check | `tsc --noEmit -p tsconfig.app.json` | 30 Nov | `e332df72`, `44a571bb`, `60ace62e` | exit 0 each time |
| Production build | `vite build --emptyOutDir` | 30 Nov | `e332df72`, `44a571bb` | built, only the chunk-size advice |
| Deployed content check | `wrangler pages deployment list` + chunk grep | 30 Nov | `60ace62e` | https://607bee0c.happy-class-mate.pages.dev; `countSuffix:"unread"` in `Admin-7j7QWI5M.js`; GitHub `Cloudflare Pages`, `deploy`, `report-build-status` success |
| **Round C4 (checkpoint 7)** | | | | |
| Regression suites, full | `node scripts/pgtest/run.mjs` (on E:) | 1 Dec | `b1a6ee8e` | 34,205 assertions across 155 suites. 3 failed: `register draft` (the lead's own change; suite updated, 96/96); `tuition bill check` and `analysis claude fallback` fail on main without C4 too, after another session's commits (`d2859e4a`, `6442ce28`), reported |
| Unit suites | `node scripts/run-bun-tests.mjs` | 1 Dec | `b1a6ee8e` | 286 pass, 1 fail: `familyDashboardBatch` calls a plain `git show`, refused on the FAT32 E: drive (environment; 287/287 on C:) |
| App type-check | `tsc --noEmit -p tsconfig.app.json` | 1 Dec | every merge to `b1a6ee8e` | exit 0 |
| Production build | `vite build` | 1 Dec | `b1a6ee8e`'s tree | built in 6 min 13 s |
| Deployed content check | wrangler + chunk grep | 1 Dec | `b1a6ee8e` | https://abdbffd0.happy-class-mate.pages.dev; the week grid's key, the in-flight payment store, the 2 kB home route chunk |
| Page loads | `aurelia-cont-vitals.mjs` (CDP, throttled phone) | 1 Dec | `b1a6ee8e` | bare address signed out: 1,016 kB / 27 files (was 1,892 / 120) |
| **Round C5 + checkpoint 7 review fixes (checkpoint 8)** | | | | |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 1 Dec | the C5 merge | 34,355 / 156 suites, 2 failed: `tuition bill check` (date-bound, not Aurelia) and `app typecheck` (fixed in `c6-lead`) |
| The suites the fixes touch | `ONLY=` 14 suites | 1 Dec | `08257796` | 1,363 assertions, 0 failed; `finance-reception-navigation` 2/2 |
| Suites shared with the materials push | `ONLY=` 7 suites | 1 Dec | `194632c6` | 257 assertions, 0 failed |
| App type-check | `tsc -p tsconfig.app.json` | 1 Dec | `194632c6` | exit 0 |
| Production build | `vite build` | 1 Dec | `08257796` | built in 8 min 57 s |
| Deployed content | wrangler + chunk grep | 1 Dec | `194632c6` | https://087b05de.happy-class-mate.pages.dev; entry 626,877 bytes with no framer-motion; the week key, the payment panel, the draft flush |
| **R9 reviews + round C6 (checkpoint 9)** | | | | |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 2 Dec | the C6 merge | 35,753 / 169 suites, 2 failed: `tuition bill check` (date-bound) and `app typecheck` (fixed in `c4a45165`) |
| App type-check | `tsc -p tsconfig.app.json` | 2 Dec | `ecd01f44` tree | exit 0 |
| The lead's changes | `ONLY=` 12 suites | 2 Dec | `e6aa6000` | 893 assertions, 0 failed |
| New suites | `school-month-stamps` 21, `preload-sign-in` 26, `public-paths` 25, `student-band-portals` 17, `schedule-grid-c6adm` 68 | 2 Dec | `ecd01f44` | all pass |
| Sticky bar pins | preview, phone frame 390, CDP measure | 2 Dec | `81ca7578` | the lesson report's bar at y 775-844 after scrolling 1,200 px; `<main>` overflow clip/visible |
| Tab underline | preview `?screen=auth`, Element.animate spy | 2 Dec | `e6aa6000` | one 200 ms FLIP from the old tab, no framer-motion loaded |
| Sign-in timing | `aurelia-cont-vitals.mjs`, local builds before / after, alternated | 2 Dec | `641466b6` +/- A41 | JS 866 -> 753 kB; `PERFORMANCE_REPORT.md` 6.3 |
| Deployed content | GitHub check-runs + chunk grep | 2 Dec | `ecd01f44` | https://3fd63c03.happy-class-mate.pages.dev; preload on /auth; "Go to Approve", "See their bills" |
| **R10 reviews + round C7 (checkpoint 10)** | | | | |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 2 Dec | `4677a6ca` | 36,044 / 172 suites, 1 failed: `tuition bill check` (date-bound, 1-5 Dec) |
| App type-check | `tsc -p tsconfig.app.json` | 2 Dec | `4677a6ca` | exit 0 |
| CSP and the preload, live | sha256 of the served script vs the live header | 2 Dec | `18605fb7` | equal: `sha256-3QJhw2FG7X1PHP6S40P2z7WjFEdPwIn2eQBhW9nD0jM=` |
| Builders' syntax | `c10-parse-check.mjs` on every changed .ts/.tsx (new this round) | 2 Dec | each C7 branch | clean |
| Deployed content | GitHub check-runs + chunk grep | 2 Dec | `4677a6ca` | https://ccd98aa1.happy-class-mate.pages.dev; "Nothing here needs approving", "Replace the report families see?", "have left the school" |
| **R11 + R12 reviews, rounds C8 and C9 (checkpoints 11 and 12)** | | | | |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 2 Dec | `55fc3d60` | **36,854 / 180 suites, 0 failed** (app and edge functions type-checks included) |
| After main's Lark fixes | `lesson-workspace`, `lesson-report-approval`, `lark-left-out-files` | 2 Dec | `d8889138` | 803, 71, 54: pass |
| App type-check | `tsc -p tsconfig.app.json` | 2 Dec | `d8889138` | exit 0 |
| CSP script hashes | `csp-headers.test.mjs` (new): all four recomputed from their files | 2 Dec | `2e403f86` | 12 pass; all four equal the live policy |
| Table head sticky rule | `aurelia-thead-sticky.test.mjs` (new, jsdom) | 2 Dec | `74891fa2` | 7 pass; 2 fail with the box rule removed |
| Lead's rendered checks | Chrome over CDP (`c13-cdp-measure.mjs`): Install 44 px, strip and h1 at one x, Motion Off durations, a toast's 200 ms, the dark disc | 2 Dec | lead commits | as stated in each commit |
| Deployed content | GitHub check-runs + every chunk from the entry | 2 Dec | `d8889138` | https://2aff4651.happy-class-mate.pages.dev; "Keep my changes", "Rebuilt: approving replaces the approved report", "waiting payments again", "No points yet this lesson", the Motion Off CSS rule |
| **R13 reviews + round C10 (checkpoint 13)** | | | | |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 4 Dec | `161de724` | 37,072 / 183 suites; 1 failed (`app typecheck`, the portrait's two props), fixed in `f20ac6f3` |
| App type-check | `tsc -p tsconfig.app.json` | 4 Dec | `f20ac6f3` | exit 0 |
| Live migration check | production catalog, read only | 4 Dec | - | `20261202160000` live: no EXECUTE for `authenticated` on the unguarded approval; PT409 in the guard |
| Capture tool | `c14-shoot.mjs` (CDP): ready marks, fonts, error bands, blank and exception checks | 4 Dec | r14 | 204 frames; 5 blank frames found and re-shot after the portrait fix |
| Deployed content | GitHub check-runs + every chunk from the entry | 4 Dec | `f20ac6f3` | https://c59d6481.happy-class-mate.pages.dev; "Not in your classes", "Asked to wait", "Read the balances again", "Numbered boxes on the days in view" |
| **The owner's checkpoint 13 review, R14 reviews, round C11 and sign-in's first paint (checkpoints 14 and 15)** | | | | |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 4 Dec | `c1858bff` | 37,249 / 184 suites, 0 failed |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 4 Dec | `6343b067` | 37,249 / 185 suites, 0 failed (`sign-in-first-paint` new) |
| Unit suites | `node scripts/run-bun-tests.mjs` | 4 Dec | `6343b067` | 309 pass, 0 fail |
| Regression suites, full | `node scripts/pgtest/run.mjs` | 4 Dec | `e8309358` | **37,249 / 185 suites, 0 failed**; `sign-in-first-paint` 98, `preload-sign-in` 53, `family-payment-guard` 684, `family-child-switch` 80, `lesson-workspace` 832 |
| eslint, changed source files | eslint | 4 Dec | `e8309358` | no new problem (`Auth.tsx`'s 3 `no-explicit-any` errors and 2 warnings are as at `5a2b1c8b`) |
| Typing on sign-in's copy | `c17-typing.mjs` (headless Chrome, slowed phone profile, every supabase.co request answered on the PC) | 4 Dec | `e8309358` | press: typed by 1.34 s, pressed 1.38 s, real page 3.97 s, one grant with the typed fields; Enter: the same; no press: fields and cursor carried, nothing sent |
| Lighthouse, local builds | Lighthouse 12.8.2 mobile x5 | 4 Dec | `e8309358` | median 97 (95 to 98), LCP 2,171 to 2,245 ms |
| Bare address on the CDN | `c17-diag4.mjs`, 15 loads each alternated with checkpoint 14 | 4 Dec | preview of `e8309358` | 30 of 30 reached sign-in; 3 slow loads per build from a stalled connection |
| CSP, live | sha256 of the served inline scripts vs the live header (`c17-csp-live.mjs`) | 4 Dec | `e8309358` | both allowed, on the deploy and on happy-class-mate.pages.dev |
| Deployed content | GitHub check-runs + every chunk from the entry | 4 Dec | `e8309358` | https://35a5d4ae.happy-class-mate.pages.dev; 413 chunks from the entry read: checkpoint 14's strings, checkpoint 15's press listener (`data-hec-submit`, `isComposing`) in the entry (6 kB as built, 3 kB as sent) and `requestSubmit` in `Auth`; the copy in `/auth` without `inert`, no form, one press target; a control string not found |
| Deployed Lighthouse | Lighthouse 12.8.2 mobile, alternated with checkpoint 14 | 4 Dec | `e8309358` | `/auth` median 93 (89 to 96), LCP 1,742 to 2,457 ms; `/` median 94 (83 to 96); checkpoint 14 alternated: 78 and 75 |

Earlier note, superseded (it described the branch before the continuation): the type-check, regression run, unit run and build on the final commit are the C3 rows above; eslint and the rollout inventory were run per checkpoint (`IMPLEMENTATION_LEDGER.md`).

## Tests whose expectations were changed by this project

Each change keeps the test's guarantee; each is listed so it can be checked.

| Test | What changed | Why |
|---|---|---|
| `nav-sections.test.mjs` | admin entries 28 -> 36; headings six -> seven (round 1), then the regrouped seven with Home on its own (round 2); new checks added (at most 8 per heading, monitor tools under one heading, sentence case, Home lit) | the eight features with no visible entry got one; the review asked for regrouping |
| `breadcrumbs.test.mjs` | a lesson report's parent is `/teacher/class-reports`; `/admin?tab=finance` reads "Home" then "Finance"; cases added | the breadcrumb pointed admins at a teacher-only page |
| `signup-form.test.mjs` | the role picker is matched as a pair of radio inputs from one literal list; the staff sentence is matched in the copy module | the form's structure changed; the roles offered did not |
| `money-write-paths.test.mjs` | `get_student_weekly_stats` removed from the pinned RPC list | its only caller, an unimported component, was deleted |
| `familyDashboardBatch.test.ts` | made-up rows in the real table shape; "today counts" replaced by held / scheduled / cancelled / future cases; learning-profile request removed | the test had encoded the bug it should have caught |
| `voice-admin.test.mjs`, `lesson-workspace.test.mjs` | cases added for new pure readers and, in round 2, for who may see a recording or a report | new code |
| `breadcrumbs.test.mjs` (30 Nov) | four cases added | a class, child, family or teacher page is named in the breadcrumb |

## Rendered checks (by the lead and by reviewers, from the preview with made-up data)

- Screenshot sets: `scratchpad/aurelia/review/c1` (first wave homes), `r2`, `r3`, `w` (every rebuilt page: sign-in, finance, admin, teacher, lesson workspace, voice, student). Desktop 1280 and phone 375, dark for the homes and sign-in, error / empty / loading states where the preview has them. All captured with reduced motion forced, so they show final states, not motion.
- Automated accessibility check in the built-in browser, 18 screens at desktop width and 4 at phone width (names, target sizes, headings, alt text, sideways scroll): results in `ACCESSIBILITY_REPORT.md`.
- Seen moving in a browser by the lead: nothing yet. Motion has been judged from code by the reviewers and from the two showcases in their still state. This is an open gap.
- Not done: any real device, the Zalo in-app browser, a screen reader, keyboard-only passes by a person, Lighthouse or other performance measurement, any signed-in run against real data.

## Workflow tests against a running app

Against the real backend in a browser: on 7 Dec 2026, against a test copy of the backend (main's migrations and edge functions on a throwaway Supabase project, deleted the same day; made-up accounts), with a local build of main `a19c1c9c`. Student homework hand-in and reload; family isolation, tuition by child in the address, the journal; teacher and TA register save and reload; the admin's family payment pressed twice and from a stale tab. All passed; one failed call (KNOWN_ISSUES A45). Details: `IMPLEMENTATION_LEDGER.md`, "Signed-in run on a test copy of the backend". Still none against production itself (no fictional login exists there).

Continuation round C1 (30 Nov), by the lead in the preview (fixture-only: real pages over the fake client, which since C1 can keep its writes across a reload with `&persist=1` and fail an upload or a save on purpose):
- Student: Home -> "Open my homework" -> `/student/assignments?homework=hw-late` -> type, Send -> saved result -> reload -> the same saved result; upload fails once -> text and photo kept -> Try again -> one upload; a grade moment shows once and not after a reload.
- Teacher: register save fails once -> "Not saved at HH:MM" with the reason, change kept -> Try again -> "Saved at HH:MM", "Lesson held".
- Finance: Summary October -> "The recorded payments" -> Recorded October, the same 13.760.000 ₫.
- Family: switch child while the first child's answer is pending -> only the second child's figures; Back -> the first child.
- Lesson Intelligence: a transcript time pressed -> `?t=6`, that line current, audio playing.

Against the real database rules (isolated authenticated, pglite with the real migrations): `student homework journey` (a fictional child hands in the form's exact row through RLS and reads it back with `get_student_homeworks`; another child can neither read it nor hand in homework not theirs).
