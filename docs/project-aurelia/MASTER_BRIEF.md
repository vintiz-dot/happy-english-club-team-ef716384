# Project Aurelia - HEC 2.0: master brief (condensed)

The owner's full directive was given in the lead session on 28-29 Nov 2026 (two messages: the first asked for an audit, foundations and a Student Home pilot; the second widened it to the whole platform, built by parallel agents). This file is the lead's faithful condensation, kept so a new context can resume. Where this file and the owner's words differ, the owner's words win.

## What is asked

Transform EVERY user-facing portal of the Happy English Club app into one coherent, premium, intelligently animated product: administrator, teacher, family, student, reception / admissions / operations, finance and payroll, Lesson Intelligence and voice administration, authentication and settings, and any module found in the repository. Build it; do not stop at a plan, a design system, one dashboard or screenshots. Continue until the acceptance conditions are met or a real external limit stops the work.

## How it must be run

- Real parallel agents (subagents / worktrees / sessions), four to six active workstreams, organised in waves: A investigate, B foundations, C portals, D flagship and cross-portal, E independent review, F corrective rounds. Waves overlap where dependencies allow.
- The lead (Fable) supervises: creative direction, architecture, contracts, file ownership, integration, judging. Opus leads complex work, Sonnet does routine transformation. An implementer never approves its own work; reviewers are separate agents looking at rendered screenshots; the lead judges on evidence.
- Fifteen threads: 01 repository intelligence, 02 design system, 03 motion, 04 admin, 05 teacher, 06 family, 07 student, 08 reception / admissions / operations, 09 finance / payroll, 10 Lesson Intelligence and voice, 11 navigation and consolidation, 12 auth / onboarding / settings, 13 independent visual review, 14 independent engineering QA, 15 integration and release.
- One integration branch; isolated worktrees per implementation agent; explicit file ownership; shared files have one owner; merge in dependency order; after each merge type-check, tests, build where practical, inspect routes.

## Non-negotiables

- Preserve: authentication, roles, RLS and policies, business rules, financial and payroll calculations, attendance and assessment logic, progression, recording, biometric consent / encryption / thresholds, bilingual support, working routes and deep links.
- No fabricated data, statistic, score or success state. No decorative waveform. Success only after the server confirms. Money is never animated.
- No production data change, no destructive migration, no secret exposed, no deployment without the owner's explicit word.
- Zero manual URL: every supported feature reachable through visible, authorised UI from the role's landing page (not only the command palette). Deep links keep working.
- Duplicate pages: investigate every candidate, consolidate the approved ones with feature parity and redirects, lose no unique capability, never merge across permission boundaries.
- WCAG 2.2 AA target, reduced motion honoured, 375 / 390 / 768 / 1024 / 1280 / 1440 (/1920) checked, Vietnamese and long names handled.
- Performance measured, not claimed: LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 (lab numbers labelled as lab).

## Design direction

Evolved Ivory: premium, warm, calm, intelligent, human. Luxury through restraint: typography, whitespace, proportion, meaningful motion. Editorial serif for headlines and stories, readable sans for operations, tabular numerals for figures. Semantic tokens for colour, type, spacing, elevation, radius, state, charts, focus, motion. Motion timing: press 80-120 ms, hover 120-180, menus 140-200, tabs 160-240, dialogs 220-320, pages 220-360, chart reveals 400-650, celebrations 700-1200. Signature experiences on real data: the HEC Welcome, the Learning Journey, the Achievement Reveal, the Learning Portrait (family), the Executive Pulse (admin), the Teacher's Day, the Intelligent Classroom (lesson workspace), the Voice Observatory. The contract is `DESIGN_CONTRACT.md`.

## Quality bar

Rubric per interface (100): visual craft 20, hierarchy and usability 15, animation and interaction 15, functional completeness 15, navigation 10, responsive 8, accessibility 7, performance 5, consistency 5. Homes and flagship areas need 95, the rest 90, no critical category under 4/5, whole product at least 92. Scores are structured judgments with evidence; technical gates are verified separately. Untested is not passed; blocked is not passed.

## Records to keep (this folder)

Repository audit, architecture, feature registry (JSON), route inventory, role matrix, navigation reachability, consolidation register, design and motion systems, agent assignments and active threads, implementation ledger, quality scorecard, per-portal status, test matrix, accessibility, performance and security reports, known issues, release readiness, rollback plan, handoff.

## Definition of done

Every portal reviewed, every feature accounted for in the registry, every major interface transformed and independently passed, consolidations done, everything reachable by UI, critical workflows tested, security and privacy intact, responsive / accessibility / reduced motion verified, performance measured, final integrated review by the lead, documentation current. Remaining external blockers are named, not hidden. Nothing is deployed automatically.
