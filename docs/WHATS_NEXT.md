# What the HEC App Needs Next

Tracked status from the 12 Dec 2026 app-feel and data audit (`@v`).

## Owner actions (manual, live site)

1. **Send every family their child's report page, once**
   - Path: `Admin > System > Fix it > Parent report pages > By class > Send to all families` (or lesson report > `Send families their page`).
2. **Set one game for home for one class, with a Finish by date**
   - Path: `Games > pick a game and question set > Set for home`.

## Product & UX fixes

| # | Finding | Status | Notes |
|---|---|---|---|
| 1 | Families not connected (3/59 report pages, 0 alerts) | Tooling Done | `Approve and share` shows family reach + one-click Fix it jump (PR #168); sending is manual |
| 2 | Home practice card missing on child's Home | Done | PR #167 adds `"A game from your teacher"` card and `"Play my game"` door |
| 3 | Child's Home was ~9 parts / 3.7 screens | Done | Choice 1 merged (PR #174): trimmed to Next thing, Teacher's game, Stars |
| 4 | Homework return rate | Waiting | Re-measure 2 weeks after families open report pages |
| 5 | Parent screens put English first and opened on gap | Done | Choice 2 merged (PR #181): Vietnamese-first across parent screens + good news first |
| 6 | Two Games entries (`Speaking games` & `Games`) in teacher/admin menu | Done | Choice 3 (PR #185): unified `Games` entry with `Class arcade` + `Speaking games` tabs |
| 7 | NOW card pointed to Homework to grade during class | Done | PR #168 opens `Games` while a lesson runs |
| 8 | Admin menu length (40+ entries) | Done | Consolidated from 36 flat sidebar rows to 17 grouped sections with `SectionTabs` |
| 9 | Vague count copy (`"7 things are open."`) | Done | Replaced vague `"things"` copy with concrete homework and home-game counts |
