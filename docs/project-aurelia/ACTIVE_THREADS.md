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

## Wave A - investigation (launched 29 Nov, parallel)

| Thread | Model | Scope | Output | State |
|---|---|---|---|---|
| A1 Repository intelligence | Sonnet | architecture, routes, roles, tests and deploy | `ARCHITECTURE.md`, `ROUTE_INVENTORY.md`, `ROLE_PERMISSION_MATRIX.md`, `inventory/A1-*` | in progress |
| A2 Administrator inventory | Sonnet | Admin.tsx and every tab, students, teachers, classes, families, schedule | `inventory/A2-admin.md`, `registry/A2-admin.json` | in progress |
| A3 Finance, payroll, reception, operations | Sonnet | Finance, Tuition, payroll, payments, checks, reception, access, Stars | `inventory/A3-*`, `registry/A3-*` | in progress |
| A4 Teacher inventory | Sonnet | every teacher page, classroom tools, boards (record only) | `inventory/A4-*`, `registry/A4-*` | in progress |
| A5 Family, student, auth inventory | Sonnet | student pages, family home, auth, account | `inventory/A5-*`, `registry/A5-*` | in progress |
| A6 Lesson Intelligence and voice | Opus | recorder, reports, speakers, transcripts, voice admin, data shapes, privacy | `inventory/A6-*`, `registry/A6-*` | in progress |
| A7 Navigation and consolidation | Opus | role-aware navigation graph, unreachable routes, duplicates | `NAVIGATION_REACHABILITY.md`, `PAGE_CONSOLIDATION_REGISTER.md`, `registry/A7-*` | in progress |

## Wave B - foundations (launched 29 Nov, parallel with A)

| Thread | Model | Branch | Owns | State |
|---|---|---|---|---|
| T02 Design system | Opus | `aurelia/design-system` | `src/index.css` (additions), `tailwind.config.ts` (additions), `public/fonts/newsreader/`, `src/components/aurelia/`, `scripts/design-tokens-check.mjs`, `DESIGN_SYSTEM.md`, kit showcase | in progress |
| T03 Motion | Opus | `aurelia/motion` | new files in `src/components/fx/`, `motionDur` in `motion.ts`, `MOTION_SYSTEM.md`, motion showcase | in progress |
| Lead | Fable | integration | contract, ledger, baselines, registering showcases, merging, type-check, render, judging | in progress |

Later waves are added here as they are launched. Work item states: Not started, Assigned, In progress, Awaiting dependency, Awaiting integration, Awaiting independent review, Needs refinement, Passed, Externally blocked.
