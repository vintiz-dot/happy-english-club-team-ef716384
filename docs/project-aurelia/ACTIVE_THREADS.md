# Active threads and agent assignments

Lead: Fable (session "Project Aurelia: HEC UI/UX transformation"), integration branch `claude/project-aurelia-hec-transformation-6d741d`. Agent ids are internal to the lead session and are not written here; agents are named by thread.

## Orchestration capabilities detected (29 Nov 2026)

| Capability | Found | Used how |
|---|---|---|
| Background subagents (Agent tool) | yes; models Sonnet, Opus, Haiku, Fable | every thread below |
| Worktree isolation per agent | yes (`isolation: worktree`) | every agent that edits code; each checks out its own `aurelia/<thread>` branch from the integration branch |
| Workflow scripts (deterministic fan-out) | yes | reserved for review waves (E) |
| Separate full sessions | yes; 26 other sessions already exist on this PC | not used: subagents report back into one ledger |
| Agent teams (shared roster) | none configured in this session | not used |
| Nested delegation | agents have the Agent tool, but on a shared 16 GB PC the lead launches specialists centrally | - |
| Browser automation | in-app browser pane + headless Chrome (`--screenshot`) against the preview harness | baselines, renders, review evidence |
| Automated tests | pgtest (node + pglite), bun unit suites, tsc, eslint, token check; no Playwright | lead only |

Safe concurrency on this machine: up to 6-8 agents when none of them type-checks, builds or runs suites (owner's experience, 23 Nov 2026); the lead runs one check on the combined code. Read-only investigators are cheap, so Wave A runs seven beside two builders.

## Wave A - investigation (done 29 Nov)

| Thread | Model | Scope | Output | State |
|---|---|---|---|---|
| A1 Repository intelligence | Sonnet | architecture, routes, roles, tests and deploy | `ARCHITECTURE.md`, `ROUTE_INVENTORY.md`, `ROLE_PERMISSION_MATRIX.md`, `inventory/A1-*` | done |
| A2 Administrator inventory | Sonnet | Admin.tsx and every tab, students, teachers, classes, families, schedule | `inventory/A2-admin.md`, `registry/A2-admin.json` | done |
| A3 Finance, payroll, reception, operations | Sonnet | Finance, Tuition, payroll, payments, checks, reception, access, Stars | `inventory/A3-*`, `registry/A3-*` | done |
| A4 Teacher inventory | Sonnet | every teacher page, classroom tools, boards (record only) | `inventory/A4-*`, `registry/A4-*` | done |
| A5 Family, student, auth inventory | Sonnet | student pages, family home, auth, account | `inventory/A5-*`, `registry/A5-*` | done |
| A6 Lesson Intelligence and voice | Opus | recorder, reports, speakers, transcripts, voice admin, data shapes, privacy | `inventory/A6-*`, `registry/A6-*` | done |
| A7 Navigation and consolidation | Opus | role-aware navigation graph, unreachable routes, duplicates | `NAVIGATION_REACHABILITY.md`, `PAGE_CONSOLIDATION_REGISTER.md`, `registry/A7-*` | done |

## Wave B - foundations (launched 29 Nov, parallel with A)

| Thread | Model | Branch | Owns | State |
|---|---|---|---|---|
| T02 Design system | Opus | `aurelia/design-system` | `src/index.css` (additions), `tailwind.config.ts` (additions), `public/fonts/newsreader/`, `src/components/aurelia/`, `scripts/design-tokens-check.mjs`, `DESIGN_SYSTEM.md`, kit showcase | done |
| T03 Motion | Opus | `aurelia/motion` | new files in `src/components/fx/`, `motionDur` in `motion.ts`, `MOTION_SYSTEM.md`, motion showcase | done |
| Lead | Fable | integration | contract, ledger, baselines, registering showcases, merging, type-check, render, judging | done |

## Wave B continued and Wave C1 (launched 29 Nov, seven agents in parallel)

| Thread | Model | Branch | State |
|---|---|---|---|
| T11 Navigation and reachability | Opus | `aurelia/navigation` | in progress |
| ADM-HOME | Opus | `aurelia/adm-home` | in progress |
| TCH-DAILY | Opus | `aurelia/tch-daily` | in progress |
| FAM-HOME | Opus | `aurelia/fam-home` | in progress |
| STU-HOME | Opus | `aurelia/stu-home` | in progress |
| FIN-PAY | Opus | `aurelia/fin-pay` | in progress |
| LI-WORKSPACE | Opus | `aurelia/li-workspace` | in progress |

Scopes and file ownership: `IMPLEMENTATION_LEDGER.md`. Later waves are added here as they are launched. Work item states: Not started, Assigned, In progress, Awaiting dependency, Awaiting integration, Awaiting independent review, Needs refinement, Passed, Externally blocked.

## Later waves (summary; the ledger has every package)

| Wave | When | What ran in parallel | Outcome |
|---|---|---|---|
| C1 | 29 Nov | seven builders: navigation, admin home, teacher daily, family home, student home, payments, lesson workspace | all merged |
| C2, C3, D | 29-30 Nov | up to seven builders at a time: admin people / profiles / classes / teaching / system, finance tuition / payroll / reports, teacher grading / classroom / materials, student doing / looking, reception and operations, family shell, sign-in, lesson workspace integration, voice administration, navigation round 2, preview coverage | all merged |
| E (review 1) | 29-30 Nov | independent reviewers (never the builder), each from rendered screenshots and the code: four homes, sign-in, finance (two), admin people and classes, admin system and operations | every area NEEDS REFINEMENT (55-80) |
| F (rounds 2-3 of the homes) | 30 Nov | four corrective builders per round, then re-reviews R2 and R3 | homes at 76-83 after three rounds |
| F (second corrective wave) | 30 Nov | seven corrective builders: sign-in, admin teaching, finance tuition and payments, admin system and operations, family home r4, student home r4, admin people and classes | all merged 30 Nov; not yet re-reviewed |
| E (review 1, rest) | 30 Nov | five reviewers: teacher daily R3, Lesson Intelligence and voice, teacher pages, student pages, engineering review of the whole change | filed; none passes; engineering review 0 blockers, 2 majors (both acted on) |
| F (third corrective wave) | 30 Nov | four corrective builders: `aurelia/li-r2`, `aurelia/stu-pages-r2`, `aurelia/tch-pages-r2`, `aurelia/tch-daily-r4` | RUNNING |

Method that held throughout: builders work in their own git worktrees, edit and commit only, and run no type-check, build or suite; the lead merges, reads every changed line near a write, a money figure or an auth call, runs the checks once on the combined code, renders the pages in the preview, and hands screenshots to independent reviewers. A builder never scores its own work.
