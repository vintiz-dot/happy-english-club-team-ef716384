# Project Aurelia - A1 Architecture (read-only investigation)

Base commit a553c4d7, branch `claude/project-aurelia-hec-transformation-6d741d`. Written by agent A1. Nothing here was run; every claim cites the file it was read from. "unverified" marks what was not read in full or could not be confirmed from files alone.

## 1. Frontend structure

### 1.1 Stack
Vite 5 + React 18 + TypeScript (non-strict: `strict:false`, `noImplicitAny:false`, `noUnusedLocals:false`, `tsconfig.app.json`), Tailwind 3 + shadcn/Radix (`src/components/ui/*`, 50 files), react-router-dom 7, @tanstack/react-query 5, Supabase JS 2, framer-motion 12 (statically imported by 72 files), recharts 2 (10 files), tiptap 3, next-themes (dark mode), `@dnd-kit`, `cmdk`, `sonner` + Radix toast (both mounted). Source: `package.json`, `vite.config.ts`. Entry: `src/main.tsx` renders `<App/>` and registers `public/service-worker.js` in production only.

### 1.2 Providers, outermost to innermost (`src/App.tsx`, lines 247-257 and 115-238)
1. `ErrorBoundary` (App, l.248)
2. `QueryClientProvider` - defaults: retry 1, no refetch on focus, staleTime 60 s, gcTime 5 min (l.95-104)
3. `TimerProvider` (`src/contexts/TimerContext.tsx`)
4. `NoiseMeterProvider` (`src/contexts/NoiseMeterContext.tsx`)
5. `AppContent`: if `useNetworkStatus().isOnline` is false it returns `OfflineFallback` and nothing else (l.118)
6. `StudentProfileProvider` - the selected child id, kept in `localStorage["selected_student_id"]` (`src/contexts/StudentProfileContext.tsx`)
7. `TooltipProvider`, then `Toaster` (Radix) and `Sonner` side by side
8. `BrowserRouter`
9. `AuthProvider` (`src/hooks/useAuth.tsx`) - needs the router (navigates on sign-out) and the student-profile context
10. `VoiceAwardProvider` (`src/contexts/VoiceAwardContext.tsx`, 903 lines) + lazy `StaffVoiceAwardOverlay` (staff only)
11. `IvoryScope` (`src/components/theme/IvoryScope.tsx`) - supplies `IvoryContext` and the next-themes `ThemeProvider`
12. siblings that draw chrome: `NavProgress`, `ProfilePicker`, lazy `AnnouncementRenderer`, lazy `RecorderBoot`
13. `AgeBandRoot` (`src/hooks/useAgeBand.tsx`) - computes the selected child's age band once for the whole app; draws nothing
14. `StartupGuard` - cold-load session check (see 1.5)
15. `RouteErrorBoundary` (resets on pathname change) then `Suspense fallback=<RouteFallback/>` then `<Routes>`

Note: `hookPreloadErrors()` (l.107, `src/lib/chunkReload.ts`) reloads the same URL once on a stale-chunk error, unless a recording is in progress.

### 1.3 Layouts - there is NO shared layout route
`Layout` (`src/components/Layout.tsx`, 533 lines) is NOT in the route tree. Every page renders `<Layout title=...>` itself, so the shell is rebuilt on every navigation (comment l.60-62: "Every page renders its own <Layout>"; a module-level `lastMarker` carries the sidebar's active marker across pages). Consequences for a re-navigation project: moving to a layout route changes all ~60 pages. Three shells in one file:
- `!user`: returns bare children.
- `hideNavigation`: bare `<main>`.
- Student / family (`role` not admin/teacher, l.133-170): paper header (logo, title, `ProfileSwitcher`, `PWAInstallButton`, `NotificationBell`, `ChangePassword`, `UserMenu`) + `StudentNavBar` ONLY when `role === "student"` (l.162) + `AgeBandProvider` + `AssistantLauncher`. A family login has NO nav bar; it gets header + `/family/dashboard`.
- Admin / teacher (`showSidebar = role === "admin" || role === "teacher"`, l.127): desktop sidebar + mobile menu built from `navGroupsFor(role, {pilot})`, `CommandPalette`, `ClassroomToolsLauncher` (holds the assistant for staff, l.~195 comment), `AdminTopBar` (breadcrumbs, quick-jump), `SectionTabs`, `AiActionBanner`, `CheckBadge` on Reports.

Related files: `src/lib/navSections.ts` (159 lines; one pure definition of the sidebar: `ADMIN_GROUPS`, `TEACHER_GROUPS`, `navGroupsFor`, `navPathActive`, `allMembers`), `src/components/student/StudentNavBar.tsx` (341; 17 `NAV` items + `ME`/`GROWNUPS` for age bands), `src/components/CommandPalette.tsx` (188), `src/lib/paletteOwner.ts` (which palette answers Ctrl/Cmd+K), `src/lib/breadcrumbs.ts` (holds `APP_ROUTES`, a hand copy of every route; `breadcrumbs.test.mjs` fails if it differs from App.tsx).

### 1.4 Contexts and hooks that shape every page
Contexts: `StudentProfileContext` (selected child), `TimerContext`, `NoiseMeterContext`, `VoiceAwardContext`, `IvoryContext` (`src/hooks/useIvory.ts`), `AgeBandContext` (`src/hooks/useAgeBand.tsx`), auth context (`useAuth`).
Key hooks (`src/hooks/`, 35 files): `useAuth` (role), `useIdentity`, `useAgeBand`, `useIvory`, `useStudentProfile` (context), `useShellQueries` (cached `loadMyStudents`), `useCheckProblems` (admin red badge), `useStaffProfile`, `useAnnouncements`, `useNetworkStatus`, `use-mobile`.
Other motion/perception state: `useMotionLevel` / `useSyncMotionLevel` (`src/components/fx/motion.ts`) puts `data-hec-motion="full|calm|off"` on `<html>`.

### 1.5 Auth and route guards
- Role resolution: `fetchRole` reads `user_roles` ordered by role; admin wins, then teacher, then first row (`src/hooks/useAuth.tsx` l.22-35). One role per session; a multi-role account is reduced to one. See ROLE_PERMISSION_MATRIX.md.
- `ProtectedRoute` (`src/components/ProtectedRoute.tsx`): redirects unsigned to `/auth`, wrong role to a dashboard with a toast; wraps admin-only routes (`allowedRole` exactly `"admin"`) in `AdminUnlockGate` (passkey/passcode once per browser session).
- `StartupGuard`: a cold load without a session goes to `/auth` unless the path is `/`, `/auth`, `/auth/reset-password`, `/claim`, or starts with `/watch/` (`PUBLIC_PATHS`, l.17-22). A session on `/` or `/auth` goes to `/dashboard`.
- Student/family/shared pages have NO `ProtectedRoute` (App.tsx l.203-222); the database (RLS) and in-page logic protect them. See ROUTE_INVENTORY.md.

### 1.6 Code layout (counts from `find`)
`src/` has 1,333 files (not counting generated). `src/pages` 64 files; `src/components` 536 `.tsx` in ~45 folders (admin, teacher, student, family, recorder, leaderboard, lessonDecks, lessonMonitor, lessonReports, fx, quest, ui, ...); `src/lib` ~125 modules plus folders (copy, finance, hecDocs, lessonDecks, levelDefense, mcp, recorder, video, voiceAward...); `src/content/lessonDecks` (about 213k lines of course content; not UI); `src/integrations/supabase/{client,types}.ts` (types.ts 6,942 lines, generated).
Orphan page files not imported by App.tsx: `src/pages/Finance.tsx` (55 lines), `src/pages/StudentGames.tsx` (29), `src/pages/TeacherRecorder.tsx` (50; its `RecorderView` is imported by `TeacherLessons.tsx`), `src/pages/TeacherTranscripts.tsx` (1,804; also imported by `TeacherLessons`). `Finance.tsx` and `StudentGames.tsx` have no import anywhere (grep `pages/(Finance|StudentGames)"` found none).

## 2. Backend

### 2.1 Supabase
Project ref `aswgmbefikhsnhogtryv` (`supabase/config.toml` l.1). 337 migrations in `supabase/migrations/` (latest `20261128200000_level_defense_portfolio.sql`). Migrations are pasted into the SQL editor by the owner; never applied by agents (root `AGENTS.md`, "Deploying"). Auth: Supabase Auth; roles in `user_roles` with enum `app_role` = admin | teacher | family | student (`src/integrations/supabase/types.ts` l.6777), `has_role(uuid, app_role)` (migration `20251012023454_...sql` l.34). RLS is the data boundary.

### 2.2 Edge functions (`supabase/functions/`, 80 folders + `_lib`)
`verify_jwt` is from `supabase/config.toml`. All listed `true` except three explicit `false` (redeem-access-code, parent-video-page, reception-feed). Three folders have NO config entry (analyze-video-submission, mcp, video-rubric): effective setting unverified (Supabase default is true, not confirmed from this repo). `config.toml` also lists `post-payment`, which has no folder. `generate-sessions/index.ts` is a 0-byte file though config lists it as `true`. Line counts are of `index.ts`.

| Function | JWT | What it does (from the file header) |
|---|---|---|
| admin-activity-logs | true | Admin Activity screen: audit trail with actor names (service role inside) |
| admin-data-export | true | Admin export of all tables, logs the export |
| admin-data-import | true | Admin import; money-deciding tables excluded (D4) |
| admin-integrity-scan | true | Orphan/duplicate enrolment and bad-status scans |
| admin-unlock | true | Server side of the admin sign-in gate (passkey, passcode, rate limit) |
| analyze-transcript | true | AI analysis of a class transcript (1,068 lines) |
| analyze-video-submission | no entry | AI draft of a video homework report: transcript + Gemini + Azure + Claude scoring |
| assignment-calendar | true | Assignment calendar data by from/to or month |
| audit-eval-proxy | true | TEMPORARY vendor-evaluation proxy, marked for teardown |
| auto-mark-attendance | true | 10 PM cron marks unmarked sessions Present (token-secured) |
| bulk-cancel-sessions | true | Checked bulk cancel (preview then act) |
| calculate-payroll | true | The ONLY payroll calculation (1,187 lines) |
| calculate-tuition | true | The ONLY writer of bills (917) |
| calculate-tuition-bulk | true | Read-only tuition for many children; never saves |
| calendar-events | true | Calendar events for teacher/TA |
| cefr-defense | true | CEFR Level Defense workflow (972) |
| chat | true | The in-app assistant, read-only by construction (1,924) |
| class-leaderboard | true | Class board: name, avatar, points only |
| close-payroll-month | true | Close/reopen a payroll month |
| compute-sibling-discounts | true | Who gets the family sibling discount for a month |
| confirm-tuition | true | Admin confirms a bill |
| create-family | true | Family + children + enrolments in one request |
| create-teacher | true | Admin creates a teacher account |
| create-teaching-assistant | true | Admin creates a TA (teacher role) |
| delete-payment | true | Reverses a payment on ledger and bill |
| explain-family-tuition | true | Admin-only AI wording of figures from calculate-tuition |
| family-payment | true | Family payment, requires confirmed month |
| generate-sessions | true | 0-byte index.ts (unverified purpose; no caller in src/) |
| generate-student-report | true | AI progress report, family copy included |
| generate-work-feedback | true | AI feedback draft on student work (staff-only draft) |
| get-speech-token | true | 10-minute Azure Speech token, 30 calls per window |
| guarded-change-refresh | true | Finishes repricing after a checked money change |
| image-generate | true | DALL-E vocabulary illustration |
| image-search | true | Fan-out image search |
| lesson-report-draft | true | AI first draft of a lesson report |
| lesson-report-file | true | Serves an approved lesson-report picture to a family |
| link-student-user | true | Admin links a login to a student |
| manage-admin-users | true | Admin user management; includes a no-sign-in bootstrap action |
| manage-demo-student | true | The single permitted demo STUDENT account |
| manage-session | true | Cancel, un-cancel, delete, move a lesson via checked RPCs |
| manage-student-access | true | Front-desk recovery, admin side |
| mark-attendance | true | Register marks with is-this-your-session check |
| mcp | no entry | AUTO-GENERATED MCP server from `src/lib/mcp` (do not edit) |
| modify-payment | true | Retired stub |
| ocr-student-work | true | OCR of photographed work |
| ocr-vocab-scan | true | OCR of vocabulary pages into staff-approval drafts |
| parent-video-page | FALSE | Public parent video page; secret link token is the key |
| pronounce-syllables | true | Azure TTS of a word (legacy name) |
| pronounce-viseme | true | Azure speech + visemes |
| reception-drive-import | true | Copies a Drive video into reception storage as the admin |
| reception-feed | FALSE | Reception TV feed; display token is the key |
| record-payment | true | Admin records money for one child-month |
| record-practice | true | Vocabulary practice answer, awards points to caller |
| recorder-retention | true | Deletes class-recorder audio past retention (runner token or admin) |
| redeem-access-code | FALSE | Family-side account recovery from a printed code |
| refresh-month-bills | true | Hourly saves missing or stale bills |
| refresh-student-profile | true | Living learning profile |
| repair-attendance | true | Seeds missing register rows (admin JWT lane) |
| reset-monthly-leaderboard | true | Admin archives and zeroes a month's points |
| reset-points | true | Admin points reset |
| sapling-grammar | true | Grammar check, 90 calls per window |
| save-word | true | Saves vocabulary entries, daily cap |
| schedule-sessions | true | Generates lessons from timetable (cron token or admin) |
| settle-bill | true | Removed; 410 stub |
| smart-dictation | true | ESL pronunciation correction (OpenAI) |
| smart-dictionary | true | CEFR dictionary entries |
| smart-family-payment | true | Family payment across children |
| snapshot-monthly-finance | true | Persists closed-month finance snapshots |
| stars-roster | true | Admin: Pixel Pal roster, stores nothing |
| stars-sync | true | Pixel Pal to HEC sync (cron every 5 min or admin) |
| student-audit | true | One student's money audit (admin) |
| student-create-migration-account | true | Migration account with random password |
| transcribe-lesson-audio | true | Audio transcription path |
| update-enrollment-rate | true | Sets an enrolment's lesson rate (checked change) |
| update-student-avatar | true | Admin avatar upload |
| video-rubric | no entry | Drafts a video homework rubric |
| voice-award | true | Voice points: Gemini parse, writes nothing |
| watch-sibling-threshold | true | Sibling discount threshold watch |
| word-enrichment | true | Word JSON enrichment |
| work-gallery-file | true | Serves an approved class-gallery file |

Shared code: `supabase/functions/_lib/` (56 modules: pricing, payroll, invoice-status, chat context, ai-gate, file-store, ...). Deno cannot import from `src/`, so some modules exist twice on purpose (payRate, payHistory, payrollSessions, invoiceStatus; root AGENTS.md "Shared modules"). A UI restyle never touches `_lib`.

### 2.3 Storage
- Supabase Storage (1 GB free cap) still holds some buckets.
- Cloudflare R2 bucket `hec-files`, served by the Worker `hec-files/worker` (`wrangler.toml`: name `hec-files`, `workers_dev = true`, `R2_BUCKETS = student-work, homework, homework-videos, class-recordings, lesson-resources, course-media, class-recorder-audio`). Browser goes through `src/lib/files.ts` (`signedUrls/upload/download/remove`); `R2_BUCKETS` in `src/lib/fileStore.ts` is the per-bucket switch (not read in full: unverified). Access rule is one SQL function `file_access_can` (root AGENTS.md "File storage").
- Photos are shrunk in the browser with `src/lib/shrinkPhoto.ts` before upload.

## 3. Other deployables
| Deployable | Where | How it ships |
|---|---|---|
| Web app | repo root `src/`, `public/` | Cloudflare Pages builds `main`; SPA fallback `public/_redirects` (`/* /index.html 200`); headers `public/_headers` (CSP is REPORT-ONLY, reports to `functions/csp-report.js`) |
| Edge functions | `supabase/functions/` | deployed by hand (`npx supabase functions deploy ... --project-ref aswgmbefikhsnhogtryv`), root AGENTS.md |
| hec-files Worker | `hec-files/worker/` | `npm run deploy` there, by hand |
| hec-docs (PDF/PNG engine + printer Worker, templates, tokens) | `hec-docs/`; output `src/lib/hecDocs/engine.generated.js` and `public/hec-docs/` are GENERATED, never edit | own CI `.github/workflows/hec-docs.yml` (Playwright, ubuntu-24.04) |
| Reception TV app | `public/reception-tv/` (`app.js`, `styles.css`) | webOS native app; ES5 / Chromium 38 ONLY; `scripts/reception-tv.mjs` |
| Lesson monitor | `scripts/lesson-monitor/` (Python; Oracle ARM VM under `server/`) | systemd on a VM and a school PC; unrelated to the web build |
| iOS phone mic shell | `ios-phone-mic/` | built on a Mac; ESLint ignores it |
| Preview harness | `preview/visual-ux/` (6 `.tsx` pages) | fake Supabase client; see `docs/` and A-series notes |
| MCP server | `src/lib/mcp/` -> generated `supabase/functions/mcp/index.ts` | `vite.config.ts` skips generation on Windows (`emitsMcpFunction`); must be rebuilt off Windows and deployed |

## 4. Localization
- No i18n library. English is the UI language; Vietnamese is shown BENEATH English on the child's surfaces.
- Copy lives in typed dictionaries: `src/lib/copy/student.ts`, `studentReading.ts`, `studentLessons.ts`, `studentVocab.ts`, `studentWalls.ts`, `studentDefend.ts`, `family.ts`, `familyTuition.ts`; entries are `{ en, vi, draft: true }` (Vietnamese "drafted by the developer and waits for a Vietnamese speaker", `studentReading.ts` header; list in `docs/VIETNAMESE_DRAFTS.md`).
- Hooks: `useCopy()` (`src/lib/copy/useCopy.ts`) and `useReadingCopy()` return `en(key)`, `vi(key)` and `beneath`. `beneath` = `viBeneath` from `useAgeBand`: always true for `early` and `young` bands, otherwise a per-device switch stored in `localStorage["hec-vi-beneath"]` (`useAgeBand.tsx`).
- Components: `src/components/student/band/Bi.tsx` and three separate `BiText.tsx` (`student/band`, `student/lessons`, `student/walls`) plus `src/components/family/FamilyBi.tsx` (4 near-duplicates; see debt). `readingLine(en, vi, beneath)` draws a bilingual span.
- Staff screens (admin/teacher) are English only; sampled, not exhaustively verified.
- Age bands (`src/lib/ageBand.ts`): `early` (grade <= 1), `young` (2-3), `junior` (4-6), `teen` (7+), unknown = `junior`; grade from date of birth with the September rollover. Applied by `AgeBandProvider`/`AgeBandRoot` as `data-hec-band` and `data-hec-scale="young"` on a wrapper, only on `/student/*` (`isChildPath`); parent screens, `/tuition`, `/schedule` carry no band. "Look" Playful/Classic per child in localStorage.

## 5. Theme, dark mode, tokens
- Design system "Ivory" (`docs/DESIGN_SYSTEM.md`); tokens and the bridge to old names are in `src/index.css` (2,026 lines) under `[data-hec-theme="ivory"]`, dark under `.dark[data-hec-theme="ivory"]` and `.dark [data-hec-theme="ivory"]`; the young scale under `[data-hec-scale="young"]` (checked by `scripts/design-tokens-check.mjs`).
- Scope: `src/lib/ivoryScope.ts` has `ROLLOUT_COMPLETE = true` (l.28) so `isIvoryRoute` returns true everywhere except `OUTSIDE_ROUTES` (empty). `IvoryScope` sets `data-hec-theme="ivory"` on `<html>` and a `useIvory()` boolean; the `IVORY_ROUTES` list is now only a record (it does not list `/admin?tab=level-defense`, `reception`, `voices`, `/teacher/level-defense` etc. and that is harmless while complete). Legacy branches still exist in code: `ivory ? ... : ...` in `Layout.tsx`, `Admin.tsx`, and shared primitives keep old classes when the context is false (tests, offline screen, print).
- Dark mode: next-themes with `attribute="class"`, `storageKey="hec-theme-active"`, default `system`; forced `light` when not ivory (`IvoryScope.tsx` l.38-47). Per-user choice in `localStorage["hec-theme:<userId|signed-out>"]` (`themeKey`); `hec-theme-boot` is read by an inline script in `index.html` before first paint (CSP hash covers it: `public/_headers`; `scripts/pgtest/csp-headers.test.mjs` fails if the script changes and the hash does not). Changing that inline script means updating the hash.
- Browser bar colour `<meta theme-color>`: `#1e3a8a` legacy, `#F7F2E9` ivory light, `#0A111E` ivory dark (`IvoryScope.tsx` l.11).
- Motion: kit in `src/components/fx/` (AmbientBackground, AnimatedNumber, Arrive, BrassEdge, Carry, InkCheck, InkRing, LiveDot, NowLine, PaperPress, Seal, SpotlightCard, Tick, Tide, flight.ts, moments/, motion.ts). Levels full/calm/off, per user in `localStorage["hec-motion:<userId>"]`, attribute `data-hec-motion` on `<html>`. Durations/ease mirror `--hec-dur-*` and `--hec-ease` in index.css.
- Tailwind: `darkMode: ["class"]`; `content` also lists dead globs `./pages`, `./components`, `./app` (only `./src/**` exists) in `tailwind.config.ts` l.6.

## 6. Switches, flags, localStorage
There is no feature-flag service. Behaviour switches found:
- Compile-time: `ROLLOUT_COMPLETE` (ivoryScope.ts), `emitsMcpFunction` (vite.config.ts), `import.meta.env.PROD` (service worker), `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_HEC_FILES_URL`, `VITE_HEC_DOCS_PRINTER_URL`, `VITE_VISEME_HEAD_URL`, `VITE_BUILD_HASH` (grep of `import.meta.env`).
- Server-side switches: `R2_BUCKETS` (hec-files wrangler vars and `src/lib/fileStore.ts`), per-class recorder pilot (`useMyPilotClasses`, shows "Lesson monitor" tab), `defense_open` per child, `recorder_settings`, `reception_settings` display token.
- localStorage / sessionStorage keys seen (grep; 39 files touch storage, list may be incomplete): `selected_student_id`, `sidebar-collapsed`, `sidebar-groups-closed`, `hec-theme:<uid>`, `hec-theme-active`, `hec-theme-boot`, `hec-motion:<uid>`, `hec-vi-beneath`, `featured_badge_id`, `celebration_seen_<studentId>`, `sound-enabled`, `sound-volume`, `hec.admin.unlock`, `hec-chunk-reload`, `hec.calendar.view`, `admin-tuition-density`, `hec.checks.keptAsCharged`, `hec.teacher.hideFinancials`, `hec.stars.*` (6 keys), `hec.lessonDecks.speech`, `hec.lark.deviceTransmitters`, `hec-recorder-install-id`, `hec-vocab-grade`, `owing-months`, `classroom-wheel-entries`, `demo_tour_completed`, `hec-newsite-overlay-dismissed`, `pdf_export_log_v1`, `hec-phone-link-device`, `hec-arrival-probe`. Look/pip per student are also stored (key names in `useAgeBand.tsx`, not listed).
- Calendar filters live in the URL (`cls`, `tch`, `st`, `todo`, `len`; `PremiumCalendar.tsx` l.99-104).

## 7. Technical debt observations
### 7.1 Files over 800 lines (excluding generated `types.ts` and `src/content/`)
| Lines | File |
|---|---|
| 6,942 | `src/integrations/supabase/types.ts` (generated) |
| 2,238 | `src/lib/recorder/controller.ts` |
| 2,026 | `src/index.css` |
| 1,924 | `src/components/leaderboard/HighScores.tsx` |
| 1,804 | `src/pages/TeacherTranscripts.tsx` |
| 1,675 | `src/components/leaderboard/StarBoard.tsx` |
| 1,525 | `src/components/leaderboard/NightLeague.tsx` |
| 1,298 | `src/pages/TeacherSmartUpload.tsx` |
| 1,255 | `src/components/admin/tabs/StarsSyncTab.tsx` |
| 1,076 | `src/components/admin/stars/StarsRecordsCenter.tsx` |
| 1,030 | `src/lib/sessionGuard.ts` |
| 995 | `src/components/admin/stars/StarsTools.tsx` |
| 984 | `src/components/vocabulary/WordExplorer.tsx` |
| 941 | `src/pages/TeacherDashboard.tsx` |
| 916 | `src/pages/TeacherBooks.tsx` |
| 903 | `src/contexts/VoiceAwardContext.tsx` |
| 858 | `src/components/admin/reports/OperationalReports.tsx` |
| 850 | `src/components/recorder/session.ts` |
| 848 | `src/lib/starsRecords.ts` |
| 809 | `src/components/lessonDecks/SlideView.tsx` |
Edge: `supabase/functions/chat/index.ts` 1,924, `calculate-payroll` 1,187, `analyze-transcript` 1,068. Board canvases (HighScores, StarBoard, NightLeague) are themed display boards excluded from the design inventory (`scripts/design-rollout-inventory.mjs` EXCLUDE list; DESIGN_SYSTEM s.17).

### 7.2 Duplicated components / names
- `BiText.tsx` x3 (`components/student/band` 32 lines, `student/lessons` 24, `student/walls` 35) + `Bi.tsx` + `family/FamilyBi.tsx`.
- `EditSessionModal.tsx` x2 (`components/admin/` 393 lines, `components/admin/class/` 212).
- `ClassSelector.tsx` x2 (`components/assignments/` 94, `components/schedule/` 128).
- `StudentJournal.tsx` x2 (page 34 lines wrapper; component 145) - a wrapper, not a true duplicate.
- Parallel "Enhanced"/"Premium" variants: `AdminJournalViewEnhanced`, `AdminTuitionListEnhanced` (beside `AdminTuitionList`, which `Tuition.tsx` still uses), `ClassCalendarEnhanced`, `TeacherJournalViewEnhanced`, `PremiumCalendar`. Not checked which old siblings are dead (unverified).
- Two calendars families: `components/schedule/GlobalCalendar.tsx` + `components/calendar/PremiumCalendar.tsx`.
- Two command palettes by design (`CommandPalette` and `AdminTopBar` quick-jump) arbitrated by `lib/paletteOwner.ts`.
- Dead page files: `pages/Finance.tsx`, `pages/StudentGames.tsx`.
- Two toasters mounted together (`Toaster` + `Sonner`).
- `ProtectedRoute` role types are re-declared in `useAuth.tsx`, `ProtectedRoute.tsx`, `navSections.ts` (`NavRole` = admin|teacher).

### 7.3 Legacy CSS utilities still in `src/index.css` (usage = files in `src/` that contain the string)
`.glass`, `.glass-sm/-lg/-primary/-muted` (19 `.tsx` files), `.glass-panel` (1), `.glass-premium` (3), `.premium-hover/-click/-focus/-glow` (0 files for `premium-hover`), `.liquid-gradient` (0), `.gemini-*` (1), `.nova-*` / `.holo-card` (5 / 0), `.starfield` (1), `.bg-aurora/.bg-citrus/.bg-glacier/.bg-mint/.bg-night` classes (0 as utilities) BUT `PageHero` takes `variant="aurora|glacier|mint|..."` and is used in 9 files (`components/quest/PageHero.tsx`), `.text-shimmer`, `.shadow-premium` (0), `.gradient-*` (0). `AmbientBackground` is used only by `Layout.tsx` (non-ivory branch) and `TeacherDashboard.tsx`. Tailwind config still carries `royalGreen`, `warmGray`, `leaderboard` colours. `scripts/design-rollout-inventory.mjs` counts the exact legacy set per file (`glass*`, `backdrop-blur*`, `text-shimmer`, `aurora/citrus/glacier/mint/night`, `animate-float*`, `shadow-q*`, `shadow-premium*`, `hover:scale-*`) and hard-coded palette classes; run it for the per-file numbers (not run here).

### 7.4 Coupling points a navigation change must keep in step
| Change | Must also update (tests that fail otherwise) |
|---|---|
| add/rename a route | `APP_ROUTES` in `src/lib/breadcrumbs.ts` (`breadcrumbs.test.mjs`) |
| move a page between menu entries | `src/lib/navSections.ts` (`nav-sections.test.mjs`: every route reachable before must stay reachable) |
| add an admin-only first segment | `ADMIN_ONLY_SEGMENTS` in `src/lib/paletteOwner.ts` |
| route per role | `IVORY_ROUTES` `roles` (`ivory-scope.test.mjs`, which is NOT listed in `run.mjs`) |
| red count on Reports | `useCheckProblems`, link `?tab=reports&view=checks` |
| student nav | `StudentNavBar.tsx` `NAV` + `lib/copy` `nav.*` keys |

### 7.5 Other
- Auth landing is inconsistent: `Dashboard.tsx` sends admin to `/schedule`, `Index.tsx` sends admin to `/admin`, `ProtectedRoute` sends a wrong-role admin to `/dashboard`.
- `Auth.tsx` offers "I am a" Student or Family at sign-up, but the server ignores sign-up metadata for authority (`handle_new_user`; AGENTS.md "Who may see and write what"); UI must not imply a self-chosen role grants access.
- `package.json` still ships `@lovable.dev/mcp-js`, `lovable-tagger`; `index.html` social images point at a `gpt-engineer-file-uploads` URL; route `/.lovable/oauth/consent` is a live path (MCP consent). Treat as history, but do not rename the route (external OAuth flow, unverified).
- `service-worker.js` cache name `happy-class-mate-v1` with stale-while-revalidate for static resources (`public/service-worker.js` l.1-84); CSS/JS hashed files are not versioned by it (unverified how it treats updated bundles).
- No `manualChunks` / build tuning in `vite.config.ts`: chunking is per lazy route only.
- Generated, never hand-edit: `src/integrations/supabase/types.ts`, `src/lib/hecDocs/engine.generated.js`, `public/hec-docs/`, `supabase/functions/mcp/index.ts`.
