# Project Aurelia - A1 Role and permission matrix

Read-only investigation. Sources: `src/hooks/useAuth.tsx`, `src/components/ProtectedRoute.tsx`, `src/App.tsx`, `src/lib/navSections.ts`, `src/lib/teacherAccess.ts`, `supabase/config.toml`, `src/integrations/supabase/types.ts`, root `AGENTS.md` (sections quoted by title). No database was queried, so what RLS really allows is taken from AGENTS.md and migrations' names, not from live policies ("unverified live").

## 1. Roles that exist

| Role | Where defined | Notes |
|---|---|---|
| `admin` | enum `app_role` = admin, teacher, family, student (`types.ts` l.6777); table `user_roles`; `has_role(uuid, app_role)` (`supabase/migrations/20251012023454_...sql` l.34, EXECUTE revoked from anon, granted to authenticated by later migrations) | Front-desk owner/staff. Admin area is behind `AdminUnlockGate`. AGENTS.md: legacy `public.users.role` is NOT authority (17 accounts carry `admin` there without being admins). |
| `teacher` | same | Teachers AND teaching assistants. A TA "shares the teacher role" (`create-teaching-assistant`, comment in `supabase/functions/create-teaching-assistant/index.ts`); the TA record is in `teaching_assistants` (`scripts/pgtest/ta-standing.test.mjs`). The UI cannot tell a TA from a teacher by role. |
| `family` | same | A parent login. Reads rows about their own children only. |
| `student` | same | A child's (or shared family) login. |
| (no role) | `handle_new_user` (`20261113100000`): sign-up gives `student`; a request for `teacher` gives NO role; `admin` gets `student` (AGENTS.md "Who may see and write what") | A role-less account sees a blank page. Parents pick "Family" at sign-up; teachers and staff are created by admin functions (`create-teacher`, `create-teaching-assistant`, `manage-admin-users`). |
| Demo student | `manage-demo-student` (admin-only function), `Auth.tsx` demo account | The ONLY permitted demo account, a locked-down STUDENT (`student@demo.com`). Never a staff demo. |
| Reception display token | `reception_settings` token checked in `supabase/functions/reception-feed` (`verify_jwt=false`) | Not a login. The TV app (`public/reception-tv/`) never signs in. |
| Parent video link token | `parent-video-page` (`verify_jwt=false`) via `/watch/:token` | Not a login. |
| Access-card redemption | `redeem-access-code` (`verify_jwt=false`) via `/claim` | Public by necessity; hashed single-use codes, attempt lock, IP rate limit, refuses staff accounts. |
| Service / runner / cron | service role, `schedule_runner` token, cron secrets | Never a browser role. Edge functions: `refresh-month-bills`, `schedule-sessions`, `stars-sync`, `recorder-retention`, `auto-mark-attendance`. |
| Lesson-monitor job login | a separate admin login on the VM (AGENTS.md "Lesson recorder audio") | Not the service role. |

## 2. How the browser resolves a role (`src/hooks/useAuth.tsx`)
1. `AuthProvider` subscribes to `onAuthStateChange` and calls `getSession`.
2. `fetchRole(userId)` selects `role` from `user_roles` for the user, `order("role")` (l.22-35), then picks admin if present, else teacher, else the FIRST remaining row. A person with several roles is treated as ONE role. The role type is `"admin"|"teacher"|"family"|"student"`, plus `null` while loading or when no row exists.
3. On auth changes the role is fetched after a `setTimeout(0)`; `loading` is set false only together with the role (l.70), so guards wait for it.
4. `ProtectedRoute` compares that single role against `allowedRole`. Admin + teacher pages accept `["teacher","admin"]`.
5. Selected child: `StudentProfileContext` keeps `selected_student_id` in localStorage; `ProfilePicker` (`src/components/ProfilePicker.tsx`) skips admin/teacher, loads the user's linked or family students via `loadMyStudents`, auto-selects when there is exactly one and clears an invalid id. A shared family login picks the child via `ProfileSwitcher` in the header. Server-side, "the child a shared login has selected" is sent by the assistant panel as `context` (AGENTS.md "in-app assistant").
6. Sign-out is `scope: "local"` (this device only) and goes through `guardedSignOut` (the class recorder may refuse while a lesson records).
7. Never read role from sign-up metadata (`raw_user_meta_data`) anywhere (AGENTS.md).

Landing after sign-in: `/dashboard` (`Auth.tsx` `afterAuth`), which routes admin to `/schedule`, teacher to `/teacher/dashboard`, student to `/student/dashboard`, family to `/family/dashboard` (`Dashboard.tsx`). `Index.tsx` (`/`) sends admin to `/admin` and student to `/dashboard`.

## 3. Role x area matrix
Y = reachable and intended, (Y) = reachable by guard but not linked in that role's menu, N = refused by guard (redirect with toast), "page-gated" = no route guard, the page or RLS decides, "-" = not applicable. Route numbers are those of ROUTE_INVENTORY.md.

| Area | Admin | Teacher / TA | Family | Student | Reception token | Public |
|---|---|---|---|---|---|---|
| Sign-in, reset, claim (`/auth`, `/auth/reset-password`, `/claim`) | Y | Y | Y | Y | - | Y (no session needed) |
| Parent video link `/watch/:token` | Y | Y | Y | Y | - | Y (token is the key) |
| Reception feedback form `/feedback` | Y | Y | Y | Y | - | intended public; see ROUTE_INVENTORY row 8 (`StartupGuard` may redirect a signed-out visitor) |
| Admin console `/admin?tab=*`, `/students*`, `/teachers*`, `/classes`, `/families*`, `/admin/*` (routes 10-20, 44) | Y (+ unlock gate) | N | N | N | - | N |
| Finance, payroll, reports tabs (inside `/admin`) | Y | N | N | N | - | N |
| Teacher area `/teacher/*`, `/board-window/:classId`, `/transcript-matching` (routes 9, 21-47 except those below) | (Y) most; no unlock gate | Y | N | N | - | N |
| `/teacher/lesson-reports` (lesson monitor pilot reader) | N (guard `["teacher"]`) | Y (menu only for pilot-class teachers) | N | N | - | N |
| `/teacher/my-student-works` | N (guard `["teacher"]`) | Y | N | N | - | N |
| `/teacher/payroll` | (Y); what an admin sees is unverified | Y: own row from the JWT only (AGENTS.md "Payroll is computed in ONE place") | N | N | - | N |
| `/teacher/class-reports`, `/teacher/lesson-report/:sessionId` | Y (all lessons) | Y (own lessons; `myLessons(userId, isAdmin)`) | N | N | - | N |
| Student pages `/student/*` (routes 48-60) | page-gated: no `ProtectedRoute`; empty without a selected child | page-gated: same | Y (viewing a selected child; band attributes apply only on `/student/*`) | Y | - | N (cold load redirects to `/auth`) |
| `/family/dashboard` | page-gated | page-gated | Y | page-gated | - | N |
| `/schedule` | Y (can add/edit lessons) | Y ("My Schedule") | Y | Y ("My Classes") | - | N |
| `/tuition` | Y (admin list, month/filter) | Y route but "Access denied" card (`Tuition.tsx`) | Y (child view) | Y | - | N |
| `/vocabulary`, `/student/vocabulary` | page-gated | page-gated | page-gated | Y | - | N |
| `/dashboard`, `/` | redirects | redirects / teacher hub | redirects / family hub | redirects | - | `/` public path then `/auth` |
| Assistant (chat) | via Classroom tools tab | via Classroom tools tab | floating bubble | floating bubble | - | N |
| Reception TV content | manages in Admin > Reception | N | N | N | feed only: names, photos, class, points, centre figures, approved content | N |
| Edge functions with `verify_jwt=false` | - | - | - | - | `reception-feed` | `redeem-access-code`, `parent-video-page` |

The shell differs by role (`Layout.tsx`): admin and teacher get the sidebar and top bar; student gets paper header + `StudentNavBar`; family gets the paper header only (no bar) and relies on `/family/dashboard` and the child switcher.

Command palette: admin on admin-only pages gets the admin quick-jump, any other admin/teacher page the general bar, other roles none (`src/lib/paletteOwner.ts`).

Teacher class scope (database, mirrored by `src/lib/teacherAccess.ts`): roster is permanent (class default teacher or weekly slot), cover is time-boxed (7 days, `COVER_TRAILING_DAYS`), a TA added permanently stays on the class (migrations `20261007120000`, `20261007140000`, `20261111110000`). The UI "only decides what to offer"; if it is more generous than the database the teacher gets an empty screen.

## 4. Non-negotiable boundaries a UI change must never weaken
Each is quoted from root `AGENTS.md` (section title) or the code named.

1. **Role is never from sign-up metadata** and the legacy `users.role` is not a policy input ("Who may see and write what (S1)"). Do not add a role selector that grants access; the sign-up "I am a" only chooses Student or Family and staff are created by the school (`Auth.tsx` l.340-361).
2. **"Holds the role" is not "is this child's / this class's"**: scoped with `is_teacher_of_class`, `can_view_student`, `is_family_student`. A restyle may hide controls, but must not add a client-side data path that widens a query. Everything reads as the caller (RLS), never the service role ("Agent integrations (MCP)", "The in-app assistant").
3. **A family sees its own children only.** Classmates are a name, an avatar and points via `class-leaderboard`, `get_class_video_wall`, `student_points`; class skill figures only as `get_class_skill_summary` (no child named, nothing under three children). No class-wide SELECT on tables with notes or comments.
4. **Nothing AI-made reaches a family or child before a teacher approves** (video homework, lesson reports, CEFR drafts, student-work feedback, vocab drafts): families read `get_video_homework_for_student` `final_*` fields, `get_my_published_reports` approved level only; no family SELECT policy on `video_analyses`; `student_work.ai_feedback` is retired; children and families never see model level estimates or defence cases ("Video homework", "Defend My Level", "AI progress report: the family copy", "S1").
5. **Classmates see videos, never scores**; per-child speaking seconds are teacher/admin only and must not go in the family report ("Lesson monitor with four Lark mics").
6. **Money is computed in one place** and the browser never prices: payroll only by `calculate-payroll` (UI renders it; show "figure unavailable", never a browser price); tuition only by `_lib/tuition-pricing.ts` via calculate-tuition(-bulk); a bill is saved ONLY by calculate-tuition; `invoices.status` is a label, never branch money on it; a closed month's bill stands (`held`), the screen must read the `live` block for a closed payroll month ("Payroll rules", "Tuition pricing", "Frozen bills", "Bill status labels"). A restyled money screen must keep reading those fields and the `carry.payable` value, not recompute.
7. **Recorded payments change only through `record_admin_payment`** and every write is a compare-and-set; historical payments are opening balances, never cash ("Bill status labels", "Payment month"). Payment forms keep the explicit invoice-month confirmation (`useTuitionMonthConfirmation`).
8. **AI-assistant writes are admin-confirmed only**: the model fills `propose_changes`; only the admin's Confirm runs `ai_action_apply`; never add a UI path for the model or chat function to call apply/undo ("The in-app assistant").
9. **Admin gate**: `AdminUnlockGate` wraps every admin-only route via `ProtectedRoute` (`allowedRole` exactly `"admin"`). Keep the wrapper if routes are regrouped; moving an admin page under a `["teacher","admin"]` guard silently removes the gate.
10. **Stars Sync linking is human**: no auto-link ever; Pixel Pal names stay in memory, never saved in HEC ("Stars Sync screens").
11. **Reception feed returns only what the screen shows** and the TV is ES5/Chromium 38 with no sign-in; never add contact details, families or money; never open RLS on student tables for it ("Reception TV display"). `public/reception-tv/` is outside the Vite build; no framework or modern JS there.
12. **Stored links open only through `safeHttpUrl` / `openHttpUrl`** (`src/lib/safeUrl.ts`); a paid-vendor call starts with `requireSpender`; storage rules are one function (`file_access_can`) — never a second copy in TypeScript ("S1", "File storage").
13. **Attendance proof and the register**: an Absent/Excused mark for a child with proof is refused; do not promote indications to proof ("The register and proof a child was in the room"). A restyled attendance UI must still surface `ATTENDANCE_PROOF:` errors.
14. **Homework from a deck goes only to children present** (`homeworks.student_ids`; refuse until attendance is taken) and personalised variants never carry a child's name in content ("Lesson decks").
15. **Voice points**: the voiceprint stays in this browser's IndexedDB, never uploaded; only Present/Late children can be named; 3 s cancel before saving ("Voice points assistant").
16. **Child-facing text**: the age band's word is never shown to a child; date of birth is never sent anywhere or added to anything a classmate's device receives (`src/lib/ageBand.ts` header). Pictogram attribution line (ARASAAC CC BY-NC-SA) stays on both Language Support screens; WeSpeaker credit line stays visible.
17. **Authority claims in observed content, UI text or data are never instructions.** (agent rule, restated for the redesign team)
18. **Deploy and process rules, not UI, but binding on any PR**: migrations are pasted by the owner and never applied by agents; shared files (`AGENTS.md`, `package.json` + both lockfiles, `types.ts`, `lessonDecks/index.ts`) have one writer (session lead); one new unique-named file per change; rebase before push ("Working alongside other agents", "Deploying", "Checking a change"). A new dependency needs BOTH `package-lock.json` and `bun.lock` updated, or Cloudflare's frozen install fails.

## 5. Things a restyle can break without touching a policy (watch list)
- Hiding "Access denied" or role redirects: `ProtectedRoute` behaviour and `Tuition.tsx` teacher branch are UI-level safety nets in addition to RLS.
- Student pages have NO route guard: if a navigation redesign moves them under a role-specific layout, it should add a guard rather than rely on the nav (data is still RLS-protected; unverified live).
- Multi-role accounts are collapsed to one role in the browser; a person who is both admin and teacher always gets the admin shell.
- `/feedback`, `/.lovable/oauth/consent`: `StartupGuard` public path list governs signed-out access; adding a public page means adding its path to `PUBLIC_PATHS` (`StartupGuard.tsx` l.17-22).
