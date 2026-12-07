# Happy English Club app

The school's website and app (teachers, students, families, admin), its database and the tools around it. Cloudflare builds the site from `main`; nothing is published through Lovable any more. Agents: read `AGENTS.md` first.

## Where things are

| Folder | What it is |
|---|---|
| `src/` | The React + Vite web app. Screens in `pages/` and `components/`, logic in `lib/`, lesson content in `content/`. |
| `supabase/` | `migrations/` (pasted into the Supabase SQL editor by the owner, in order) and `functions/` (edge functions, deployed by hand). Read `supabase/AGENTS.md`. |
| `scripts/` | Tests (`pgtest/`, `*.test.ts`), the lesson monitor (`lesson-monitor/`), lesson-deck tools, and the `CHECK-` / `REPAIR-` / `ROLLBACK-` SQL the owner runs by hand. |
| `public/` | Static files served as they are, including the reception TV app (`reception-tv/`) and the generated `hec-docs/` assets. |
| `functions/` | Cloudflare Pages functions on the site itself (the `/hec-files` relay, CSP reports). |
| `hec-docs/` | The document engine that makes every PDF; its own package and CI. |
| `hec-files/worker/` | The Cloudflare Worker in front of the R2 file store. |
| `classroom-laptop/` | HEC Classroom, the Windows app for the recording laptop; its own package and CI. |
| `ios-phone-mic/` | The iPhone microphone app shell (built on a Mac). |
| `firmware/` | The reception ESP32 board. |
| `preview/visual-ux/` | Screens rendered with made-up data, no sign-in (below). |
| `docs/` | Specs, runbooks and design notes. `docs/agents/` holds the agents' rules by topic; `docs/evidence/` and `docs/project-aurelia/` are past review rounds. |
| `drizzle/` | Old. `supabase/migrations/` is the real migration tree (see `drizzle/README.md`). |

## Working on it

```sh
npm ci            # on Windows add --ignore-scripts
npm run dev       # http://localhost:8080
npx tsc --noEmit -p tsconfig.app.json   # type-check the app (plain tsc at the root checks nothing)
npm run test:bun  # unit suites
npm run test:pg   # database and app suites, about 8 minutes
```

Keep `package.json`, `package-lock.json` and `bun.lock` in step: Cloudflare installs with the frozen `bun.lock`, and a lockfile that disagrees fails the deploy. The `website` workflow in `.github/workflows/` runs the same install and every check above on each pull request and push to `main`.

## Visual UX preview

`preview/visual-ux/` renders four real screens (student home, student homework, family, teacher) over a fake Supabase client with made-up data, no sign-in: `node ./node_modules/vite/bin/vite.js --config preview/visual-ux/vite.config.ts`, then open `http://localhost:8091/?screen=student-home&state=ok&theme=light` (screens: student-home, student-homework, family, teacher; states: ok, error, empty). It never talks to the real project. Four admin screens (made-up school, signed in as an admin) are there too: `?screen=admin-overview` (Admin overview with the Alerts "Review N" rows; `state=error` also fails the counts and the alerts, `state=error&part=counts` fails only the counts so the "Count unavailable" rows show), `?screen=admin-tuition&month=YYYY-MM` (the /tuition list: paid, partial, unpaid, credit, sibling-discount and "being calculated" bills), `?screen=admin-payroll` (Admin > Payroll for an open month; add `&period=closed` for a closed one with its `live` block and the carry-forward panel) and `?screen=admin-dialogs&dialog=close|payment` (CloseMonthDialog or RecordPaymentDialog open over the tuition screen). All take `&state=ok|error|empty&theme=light|dark`. The admin answers of `calculate-tuition-bulk` and `calculate-payroll` are in `preview/visual-ux/adminFixtures.ts`. If a theme change does not show after navigating in the same tab, reload the page.
