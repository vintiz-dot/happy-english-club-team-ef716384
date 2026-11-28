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

Not run on the latest commits: the lead's fixes after 8036647b and the last corrective round (still being built when this was written) have had syntax checks only; a final type-check, regression run, unit run and build on the final commit are the last step before hand-over, and this table gets their rows. `eslint` has not been run at all. `design-rollout-inventory` has not been rerun since the baseline.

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

None. The preview mounts real pages over a fake database, which proves rendering and states, not end-to-end behaviour. No workflow (marking a register, recording a payment, handing in homework) has been exercised against a real backend in this project.
