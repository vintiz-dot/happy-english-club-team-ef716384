# R2-ADMIN-SYSTEM-OPS: independent review, round 2

Reviewed HEAD 4da6537d (integration branch). Round-2 code: `045fe214` (ADM-SYSTEM, OPS, FAM-SHELL: `aurelia/adm-sys-ops-r2`), `5f9c6773` (ADM-TEACHING: `aurelia/adm-teaching-r2`), lead's `9af7aa34` (assignment analytics fails on a failed read). Packages compared with base `a553c4d7`. Read-only: nothing was run, no database or network was queried. Screenshots from `scratchpad/aurelia/review/r4/` (made-up data, reduced motion forced). Motion judged from code, not seen. Dialogs, the child picker, the switcher, announcements and the assistant panel are not in the screenshots: judged from code only.

## Verdicts

- Account and security, admin users and data tools: **74/100 - NEEDS REFINEMENT**
- Reception, public feedback form, enrolment requests and access cards: **71/100 - NEEDS REFINEMENT**
- Automation, attendance repair and Stars Sync: **71/100 - NEEDS REFINEMENT**
- Assignments overview, journal, Level Defence and student-work gallery: **72/100 - NEEDS REFINEMENT**
- Child picker, announcements and the assistant panel: **71/100 - NEEDS REFINEMENT**

Bar: 90 each and no category under 4. No interface reaches it. Round 2 fixed almost every R1 finding properly, and the safety picture is now good (the test-admin shortcut is gone, the import confirm tells the truth, Level Defence labels three kinds apart, Sync asks first). What keeps the scores down is a set of new truth defects found this round (a false "Import successful", a Level Defence list that reads a failed read as "no level", a second schedule tool that calls the same writing function "safe", a generator report that cannot show its counts), the real enrolment-requests page having no heading at all, the Section primitive squeezing headings at 375 px, and large areas still not captured at phone width.

Note on R1: the R1 total for interface 1 was mis-added. Its own ratings give 12 + 12 + 9 + 9 + 6 + 4.8 + 5.6 + 4 + 3 = **65.4**, not 75.4. The round-2 movement for interface 1 is therefore +9, not -1.

## Scoring

### 1. Account and security, admin users, data tools (74.4)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | admin-account-1280.png: one description per section (y~376, ~691, ~998), sentence-case labels ("Organisation name", "Bank name"); admin-data-1280.png: calm tabbed page, one primary button |
| Information hierarchy | 15 | 4 | Profile, sign-in, payment details in the right order; Data tabs say what each list is ("Sign-in accounts" vs "Administrators", "Raw log" pointing to Activity) |
| Animation and interaction (code) | 15 | 4 | Busy labels on every write ("Importing...", "Saving..."), named confirms whose safe button is worded ("Keep data as it is", "Keep the current role"); one shared `loading` flag relabels buttons on other tabs (`DataTab.tsx:143`, used by export, import, scan and logs). Motion judged from code, not seen |
| Functional completeness | 15 | 3 | The import confirm now reads the real export (`DataTab.tsx:74-115`) and the result is titled by the run (`:146, :192, :208`), but a real import with failed tables still toasts "Import successful" (`:209-212`, finding M1), and a dry run of an unreadable file gets a raw parser toast instead of the clear ErrorState a real run gets (`:230-233`, finding m6) |
| Navigation | 10 | 4 | "Show every account, to promote one" keeps Promote reachable without a second full list on screen; Raw log has "Open the Activity page" |
| Responsive | 8 | 3 | No 375 px capture of Data, Sign-in accounts or Account; code has RowList forms and a "More" menu per Users row, but untested is not passed |
| Accessibility | 7 | 4 | Failed sign-in read is an ErrorState with Retry (`AdminSecurityCard.tsx`), `aria-live` on the admin count line, Select labels bound |
| Performance | 5 | 4 | No new reads; filtering derived from the list already read |
| Consistency | 5 | 3 | Five different date helpers in these packages alone (`AdminUsersManager` dayjs `shortDate`, `AttendanceRepairTool.tsx:28` local `dayLabel`, `ReceptionTab.tsx:82` local, `levelDefenseLabels.tsx:71` exported, gallery dayjs); Activity shows "29 Nov, 09:00" without the year the house short date carries (admin-activity-1280.png y~640); Approvals keeps old AlertDialogs |

16 + 12 + 12 + 9 + 8 + 4.8 + 5.6 + 4 + 3 = **74.4**

### 2. Reception, feedback form, enrolment requests, access cards (71.0)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | admin-reception-1280.png is clean (icon in the 64 px box, Delete in destructive-quiet, "Front desk" eyebrow); but admin-reception-375.png squeezes "What is on the screen now" into a 110 px column of four lines beside "Add to the screen" (y~390-690), and the item title wraps to three lines beside the "Showing" badge (y~720-880) |
| Information hierarchy | 15 | 4 | Reception tabs by job with counts; requests list leads with "2 requests waiting. Approving enrols the child in the class from today." |
| Animation and interaction (code) | 15 | 4 | Feedback Send sticks above the keyboard on a phone (`ReceptionFeedback.tsx:155`), "Try again" after a failed send, every native `confirm()` gone. Motion judged from code, not seen |
| Functional completeness | 15 | 4 | "Send another" now resets name, contact, consent, relation (`ReceptionFeedback.tsx:69-79`); token reset, TV off, deletes all confirmed with consequences stated |
| Navigation | 10 | 3 | The real `/admin/enrollment-requests` page has no page heading or description at all (`App.tsx:97-109`: `PageLayout title=...` + the manager, which draws none); the screenshot shows a heading only because the preview stand-in adds one (finding M5). Reception's third tab is cut at 375 px with no scroll cue (admin-reception-375.png y~344 "The screer") |
| Responsive | 8 | 3 | feedback-375.png good (48 px targets, chips wrap, sticky Send); admin-reception-375.png header squeeze above |
| Accessibility | 7 | 3 | Requests page has no h1 (heading order starts at the table caption); feedback Vietnamese lines carry `lang="vi"` only on the button (`ReceptionFeedback.tsx:159`, one occurrence), so screen readers read the Vietnamese lines with English pronunciation |
| Performance | 5 | 4 | Reads unchanged |
| Consistency | 5 | 4 | Delete weight fixed, eyebrows match the menu group, house dates |

12 + 12 + 12 + 12 + 6 + 4.8 + 4.2 + 4 + 4 = **71.0**

### 3. Automation, attendance repair, Stars Sync (71.4)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 4 | admin-automation-1280.png: the sync block is a sans h3 in its own bordered block (y~630-925), no serif-in-sans; the "Not run from this page yet" EmptyState with icon is heavier than the card needs (y~760-880) |
| Information hierarchy | 15 | 3 | Two tools on the same tab run the same writing function for a month: "Generate sessions for a month" (`SessionGenerator.tsx:45`, `schedule-sessions` mode future-only) described as "Safe to run again: it does not duplicate lessons" (`AutomationTab.tsx:101`, screenshot y~513), and "Sync lessons..." (`ScheduleStatusCard.tsx:91`, the same call without a mode, same default) described with its three effects behind a confirm (finding M3) |
| Animation and interaction (code) | 15 | 4 | Repair: dry run, numbered apply, inputs drop the dry run, the class clears with the child; Sync: confirm with "Not now" / "Sync the lessons" / "Syncing...". Motion judged from code, not seen |
| Functional completeness | 15 | 3 | The sync card's counts are fixed (`countOf`, `ScheduleStatusCard.tsx:75`), but the generator on the same tab still reads `report.created.length` of a number (`SessionGenerator.tsx:62, 66, 70` and the toast at `:4-6` of its handler): its report shows empty counts and the toast says "Created: 0" every time (finding M4) |
| Navigation | 10 | 4 | Five tabs by what the tools change; every line says what changes and when |
| Responsive | 8 | 3 | Nothing captured at 375 px; RowList forms exist in code |
| Accessibility | 7 | 4 | `aria-labelledby` on the sync section, `aria-live` on its result, refusals in `role="alert"`; the students-failed ErrorState has no `retrying` (`AttendanceRepairTool.tsx` new block) |
| Performance | 5 | 4 | No change in reads |
| Consistency | 5 | 3 | Two reports of one function drawn two ways (Stat row vs `dl` with `text-hec-figure`); Stars Sync's inner sections still on old cards |

16 + 9 + 12 + 9 + 8 + 4.8 + 5.6 + 4 + 3 = **71.4**

### 4. Assignments overview, journal, Level Defence, student-work gallery (72.0)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | admin-level-defence-1280.png: the table now fits (Manage at x~1110-1202, not cut), names whole, dates "20 Oct 2026"; but the level Select is too narrow for its placeholder in every row without a level, at all three widths ("Set a / level", x~575 y~716, 1024.png x~645 y~840, 375.png x~282 y~1096; `LevelDefenseTab.tsx:243` `w-28`); "Test results" shows a bare "0" (y~707) |
| Information hierarchy | 15 | 4 | The three kinds are explained once above the list (`LevelKindsKey`, screenshot y~490-590) and again in Manage; Defence column = switch + word + state |
| Animation and interaction (code) | 15 | 4 | Approve now opens a dialog naming child and level with "Not yet" focused first and failure kept in the dialog (`CefrDraftsCard.tsx:178-221`); bulk confirm counts. Motion judged from code, not seen |
| Functional completeness | 15 | 3 | Only the enrolment read throws (`LevelDefenseTab.tsx:145`); a failed read of claims, approved levels or running tests is shown as "No level yet" / "None yet" / not running (`:168-175`, finding M2). Assignments caption now contradicts the hook (`AssignmentsOverview.tsx:252-255` vs `useAssignmentAnalytics.ts:98-101`) |
| Navigation | 10 | 4 | Filters with live count, reset, Manage per row |
| Responsive | 8 | 4 | admin-level-defence-1024.png and -375.png: RowList with Defence first, full-width Manage, no overflow |
| Accessibility | 7 | 4 | sr-only meaning for every state badge (`:304`), named checkboxes and switches; the off switch is near invisible for rows without a level because the disabled Switch is `opacity-50` on a glass track (`ui/switch.tsx:12`; 1280.png y~716), with no reason given for why it is disabled |
| Performance | 5 | 4 | Counts derived from rows already read |
| Consistency | 5 | 3 | Level defence and Journal have no eyebrow while Account, Data, Activity, Automation, Reception do (1280.png top); "standardized" in the page description vs "Standardised test results" in the RowList (`:327` vs `:492`) |

12 + 12 + 12 + 9 + 8 + 6.4 + 5.6 + 4 + 3 = **72.0**

### 5. Child picker, announcements, assistant panel (71.4)

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | Not captured; could not judge beyond code (calm Radix dialog, two-line suggestion buttons for a family) |
| Information hierarchy | 15 | 4 | Family intro and suggestions bilingual; the picker's way out comes after the list |
| Animation and interaction (code) | 15 | 3 | Messages now follow `useMotionLevel` (`AssistantChat.tsx` `arrive`), but the panel itself opens with `animate-hec-in` = `--hec-dur-3` 420 ms (`AssistantLauncher.tsx:75`, `tailwind.config.ts:365`), above the 280 ms overlay token, and the app's Off level does not stop it (`index.css` only zeroes it for the OS request; `html[data-hec-motion="off"]` covers only page-enter and skeleton, `:2212, :2225`). Motion judged from code, not seen |
| Functional completeness | 15 | 4 | Escape and "Back to the family home" leave the picker for a family (`ProfilePicker.tsx` diff); launcher decided by birth-date band |
| Navigation | 10 | 4 | Switcher titled "Choose a child / Chọn con", long name wraps |
| Responsive | 8 | 3 | Not captured; announcement and launcher positions read `--hec-bottom-bar` with four different fallbacks (3.75 rem launcher, 4.5 rem footer strip, 0 px toast, 5.5 rem Layout) |
| Accessibility | 7 | 4 | "Assistant (AI)" read aloud, focus moves into the panel and back to the bubble on Escape; picker's Vietnamese in `text-hec-ink-faint` at caption size is the weakest contrast on the dialog |
| Performance | 5 | 4 | No new reads |
| Consistency | 5 | 4 | Copy keys with Vietnamese drafts in `family.ts` |

12 + 12 + 9 + 12 + 8 + 4.8 + 5.6 + 4 + 4 = **71.4**

## R1 findings and their state

| # | R1 finding | State | Evidence |
|---|---|---|---|
| 1 | Blocker: "Use Test Admin" with a password in the bundle | **Fixed in code** | Removed in 59204c4f; grep of `src` and `preview` for the handler, the label and the e-mail finds nothing; the old password string is in no file under `src`, `preview`, `docs` or `public`. Not verifiable here: whether that account still exists or holds admin in production (owner, SQL editor) |
| 2 | Major: import confirm could not count the export | **Fixed** | `DataTab.tsx:53` `SERVER_IMPORTS` equals the function's `IMPORTABLE` (`admin-data-import/index.ts:21`); rows read under `tables` (`:84`) |
| 3 | Major: result label followed the checkbox | **Fixed** | `importResult.dryRun` set from `runWasDry` (`:192, :208`), title reads it (`:376`) |
| 4 | Major: Level Defence table overflow | **Fixed** (residue: Select placeholder wraps, bare "0") | Table from `xl` (`:426`), RowList below (`:472`); screenshots at 1280, 1024, 375 have no overflow |
| 5 | Major: "Check status" writes lessons | **Fixed** on the card; **not fixed** on the tab (M3, M4) | `ScheduleStatusCard.tsx:124-132, 247-264`; the sentence is true against `schedule-sessions/index.ts:525, 602-623, 671-700` |
| 6 | Major: early band gets the assistant by choosing Classic | **Fixed** | `AssistantLauncher.tsx:28, 56` uses `natural.band` with `natural.known` |
| 7 | Major: AI estimates styled as approved; one-click approve | **Fixed** | `levelDefenseLabels.tsx`; success tone only in `ApprovedBadge`; table states brass/neutral/dashed (`LevelDefenseTab.tsx:95-105`); approve behind a named confirm (`CefrDraftsCard.tsx:178-221`) |
| 8 | Minor: repair confirm "exactly the N" | **Fixed** | Confirm text now says the server checks again; class cleared with the child |
| 9 | Minor: enrolment requests header | **Not fixed**, and worse than the screenshot shows (M5) | `App.tsx:97-109`; the heading in admin-requests-1280.png comes from `preview/visual-ux/EnrollmentRequestsPage.tsx:11-13`, which the real route does not render |
| 10 | Minor: AI label hidden, focus, motion | **Fixed** (residue m8: panel entrance) | `AssistantChat.tsx` "(AI)" read aloud; `AssistantLauncher.tsx:34-36` focus |
| 11 | Minor: reception thumbnail and button weights | **Fixed** | admin-reception-1280.png y~575: icon, no word; Delete destructive-quiet |
| 12 | Minor: "Send another" kept the sender | **Fixed** | `ReceptionFeedback.tsx:69-79` |
| 13 | Minor: demo form hidden on failed read | **Fixed** | ErrorState above the form; "unguessable" removed |
| 14 | Minor: repeated descriptions | **Fixed** | admin-account-1280.png: one line per section |
| 15 | Minor: two account lists | **Partly** | "Administrators" filtered to admins by default, "Show every account, to promote one" brings the rest; still two lists by design (Promote vs Change role are two server actions) |
| 16 | Minor: waiting vs oldest-waiting definitions | **Fixed** | `AssignmentsOverview.tsx:63` both use `submitted` |
| 17 | Minor: gallery legacy badges | **Fixed** | `StatusBadge` with worded statuses, unknown values capitalised, not guessed |
| 18 | Minor: serif card heading in a sans card | **Fixed** | Sans h3, block beside the generator (screenshot y~659) |
| 19 | Minor: dead `handlePreview` | **Fixed** | Removed |

## Verified in code

**a. "Use Test Admin": gone.** No match for `handleCreateTestAdmin`, "Use Test Admin" or the e-mail anywhere in `src` or `preview` at HEAD. Removed by 59204c4f ("Remove the 'Use Test Admin' shortcut"); at `a553c4d7` it was `AdminUsersManager.tsx:222` and `:278`. The literal password from history occurs in no file under `src`, `preview`, `docs` or `public` (checked by length and exact match, not printed: [removed]). It still lives in git history (a4ba8786 onwards) and in the bundles built before 59204c4f, so the owner should treat that password as public and check the account in production.

**b. Data import: yes, the confirm names exactly the tables the function writes.** `SERVER_IMPORTS = families, students, teachers, classes, bank_info` (`DataTab.tsx:53`) equals `IMPORTABLE` (`admin-data-import/index.ts:21`); every other table in the file is listed as "In the file, not imported"; the fee sentence matches `STRIPPED = { classes: ['session_rate_vnd'] }` (`:26`); "Records with the same id are overwritten" matches `.upsert(records)` (`:126`). The client's "part is not a list of records" check matches the server's zod schema (`:10`). A real import can never be titled a dry run afterwards: the mode is captured at the start of the run (`:192`) and stored with the answer (`:208`); the title reads only that (`:376`). An unreadable file in a REAL run: `readImportFile` returns a reason, an ErrorState names the file and says nothing was sent (`:240-243, :365-370`), and no dialog opens. In a DRY run it is not pre-read (`:230-233`): a non-JSON file produces a toast "Import failed" with the raw parser message; a file without `tables` goes to the server, whose dry run answers ok with no counts, and the page says "The server's answer lists no tables" without saying the file would import nothing (m6). New defect: a real import whose upserts fail per table still toasts "Import successful / Data imported successfully" (`:209-212`), because the server answers `ok: true` with `{ error }` per table (`index.ts:127, 142`) (M1).

**c. Level Defence: yes, with one gap in reads.** Three kinds labelled apart in one module (`levelDefenseLabels.tsx`): `ApprovedBadge` (success, the only success tone), `CaseBadge` (brass when defended, neutral when not, worded "Case"), `AssistantBadge` (neutral, dashed, worded "Assistant's ..."). Every case and audit state in the table (`LevelDefenseTab.tsx:95-105`) and panel (`CefrDefensePanel.tsx:46-48, 103-118, 310, 345-348`) uses Case or Assistant badges; the summary says "It is not an approved level: a teacher decides" (`:53`). The word "Approved"/"approved" appears only on the growth-chart level (`LevelDefenseTab.tsx:293`, header "Growth chart (approved)"), the key, the source name "Teacher-approved level" (`CefrDefensePanel.tsx:33`, which is a teacher level, correct) and the approve action itself. Approving: "Approve B1…" opens an AlertDialog titled "Approve Level B1 for {full name}?", saying the child and family will see it and the chart date; Cancel ("Not yet") is focused first; the rpc and its arguments are unchanged (`CefrDraftsCard.tsx:95-107, 178-221`). Nothing reaches a child or family from these screens: routes are admin (`App.tsx:187, 193`) or teacher/admin (`:208`); no read or write path changed. Gap: a failed read of claims, approved levels or running tests is shown as "No level yet" / "None yet" (M2).

**d. "Sync lessons": yes, the sentence is true.** Read against `schedule-sessions/index.ts`: no `mode` means future-only (`:144`); it creates missing timetable lessons, never before today (`:525`) and not for archived, missing or busy teachers; it changes the teacher only of Scheduled, non-manual lessons dated today or later (`:602-623`); it deletes Scheduled, non-manual lessons from today on that are no longer on the timetable (`:671-700`); then it calls calculate-payroll (`:248`) and not tuition (`:260-267`). The confirm (`ScheduleStatusCard.tsx:250-258`) states all four, that held, cancelled and hand-added lessons are not changed, and that the count is known only afterwards. One footnote: `normalizeFutureHeld` (`:337-368`) would set future Held lessons back to Scheduled, which the confirm does not mention; its own comment says the select has always failed in production, so the sentence is true in practice. Not fine: the "Schedule generation" tool on the same tab calls the same function and is described as "Safe to run again" (M3), and its report reads counts that are numbers as lists (M4).

**e. Assistant launcher: yes for a child.** `AssistantLauncher.tsx:56`: hidden when `role === "student" && natural.known && natural.band === "early"`; `natural` is the band from the date of birth alone (`useAgeBand.tsx:132-135`), and only `band` is shifted by the look (`:164`). A child whose date of birth is not known yet is offered it (as before). For a family it does NOT follow the children's bands: a family login is always offered it, by the FAM-SHELL truth table ("the parent reads it"); what follows the children is the server-side scope (the `chat` function's context from the JWT and `selected_student_id`, unchanged). If the lead's rule means the family offer should depend on the children, that is not implemented; say so to FAM-SHELL.

**f. Child picker: yes.** A family leaves with Escape (`onEscapeKeyDown` calls `navigate("/family/dashboard")`) or the "Back to the family home / Về trang chủ của gia đình" button after the list; other roles keep the old must-choose behaviour. Storage unchanged: `git diff a553c4d7 HEAD -- src/contexts/StudentProfileContext.tsx` is empty; the only calls are the same `setStudentId(student.id)`.

**g. Reception token and the TV: yes.** `git diff a553c4d7 HEAD --stat -- public/reception-tv supabase/functions/reception-feed` is empty. The token field shows 24 dots until "Show the token" (`ReceptionTab.tsx:907`, as before); no `console.*` in the file; Copy and "Make a new token" (behind a named confirm, `:930-937`) unchanged. As before, the token is in the preview iframe's URL hash and the "Open full screen" link (`:863`), which is how the preview works; not new.

**h. Stars Sync: yes.** Only the eyebrow and the header sentence changed in round 2 (`StarsSyncTab.tsx`); "every five minutes" is true (`20261027100000_stars_sync_engine.sql:1034`, `*/5`). `src/components/admin/stars/*`, `starsLink.ts`, `starsRecords.ts` unchanged since the base; links are still written only on the admin's button, and the localStorage keys hold section names and ids, not names.

**i. Writes: yes, same arguments and order.** Across all 35 files in these packages, `git diff a553c4d7 HEAD` adds or removes no `.insert(`, `.update(`, `.upsert(`, `.delete(`, `.rpc(` or `functions.invoke` line, and no request body. Changes are only where a call is triggered: from a row button into a confirm's `onConfirm` (device removal, QR removal, user delete, revoke, demo off, reception delete, feedback delete, TV off, token reset, enrolment decline, repair apply, cefr approve) and the removed test-admin form filler. Enrolment approve still enrols first and marks resolved after (`EnrollmentRequestsManager.tsx:94-105`, same as base). Level Defence `rowMutation` / `bulk` / `invokeDefense` bodies unchanged.

**j. Public feedback form: yes.** A signed-out visitor can only insert: `GRANT INSERT ON public.reception_feedback TO anon` and the read/update/delete policies are admin-only (`20261116090000_reception_display.sql:64-79, 125`); the page never selects (`ReceptionFeedback.tsx:40-44`) and reads nothing about any child. When the insert fails, the thank-you does not show, every field is kept, the error is `role="alert"` with "Your words are kept", and the button reads "Try again / Thử lại" (`:45-46, 146-160`); the rate-limit refusal gets its own bilingual sentence.

## Findings, most severe first

No Blocker this round.

**[Major] M1. A real import says "Import successful" when tables failed** - `src/components/admin/tabs/DataTab.tsx:209-212`. The server answers `{ ok: true, results }` with `{ error }` for each table whose upsert failed (`admin-data-import/index.ts:127, 142`), so a restore that wrote nothing to `students` toasts "Import successful / Data imported successfully". Why: this is a write to live data; the loudest signal says success while records were not restored (the list under it is right, the toast is not). Fix: after a real run, count tables with `error`; if any, toast "Import finished with problems: N tables not imported" (destructive variant) and title the result "Import of {file}: some tables were not written"; only an all-clear run says "imported". Keep the dry-run toast as is. File: `DataTab.tsx`.

**[Major] M2. Level Defence reads a failed read as "no level"** - `src/components/admin/tabs/LevelDefenseTab.tsx:138-175`. Only `enr.error` throws (`:145`). If `cefr_level_claims` fails, every child shows "No level yet" with the switch disabled; if `cefr_assessments` fails, "Growth chart (approved): None yet"; if `cefr_defense_tests` fails, a running test is not shown and the switch is enabled. Why: the brief's truth rule; an admin who sees "No level yet" may set a level over a claim that exists, and "None yet" denies an approved level the family already sees. Fix: throw on `claims.error`, `points.error` and `tests.error`; keep `std` tolerant only when its error is the missing-table case (PGRST205 / 42P01, the migration note at `:10-11`), otherwise throw too. The existing ErrorState (`:397-403`) then covers it. File: `LevelDefenseTab.tsx` (ADM-TEACHING).

**[Major] M3. The same writing function is offered twice on Automation > Schedule, once as "safe"** - `src/components/admin/tabs/AutomationTab.tsx:99-111`; admin-automation-1280.png y~485-600 and ~630-925. "Generate sessions for a month" (`SessionGenerator.tsx:45`, mode `future-only`) and "Sync lessons..." (`ScheduleStatusCard.tsx:91`, no mode, which defaults to `future-only`) call `schedule-sessions` the same way; the first is described "Creates a month's lessons... Safe to run again: it does not duplicate lessons", the second lists create / re-teacher / delete behind a confirm. Why: an admin reading the first line learns nothing about deletions and re-teachering; two buttons for one job invite running it twice. ADM-TEACHING flagged the sentence to the lead; it is unchanged. Fix: one tool. Keep the generator (it chooses the month) and give it the sync card's report and the sync confirm's sentence, or keep the sync card and drop the generator from this tab; at the least change the description to "Creates, re-teachers and removes upcoming lessons to match each class's weekly timetable. Asks first." Files: `AutomationTab.tsx` (OPS), `SessionGenerator.tsx` (ADM-CLASSES).

**[Major] M4. The generator's report cannot show its counts** - `src/components/admin/SessionGenerator.tsx` handler (`data.created?.length`, `data.updated?.length`, `data.removed?.length`) and report (`report.created.length`, `.updated.length`, `.removed.length`). The function returns these as numbers (`schedule-sessions/index.ts:278-280`); the lists are `createdSessions` / `updatedSessions` / `removedSessions`. So the toast always says "Created: 0, Updated: 0, Removed: 0" and the report's figures render empty. Why: a run that deleted lessons reports that it removed none. The sync card fixed the same bug (`countOf`); the generator beside it was left. Fix: use the same `countOf` (number or list) in both places, or read `createdSessions.length`. File: `SessionGenerator.tsx` (ADM-CLASSES; route to its owner).

**[Major] M5. The real enrolment-requests page has no heading; the screenshot shows one only from the preview stand-in** - `src/App.tsx:97-109` renders `PageLayout title="Enrolment requests"` and the manager, which draws no `PageHeader` (`EnrollmentRequestsManager.tsx:165-168` starts with the count line); the shell puts the title only in the breadcrumb (`AdminTopBar.tsx:133`). admin-requests-1280.png's h1 and its false sentence come from `preview/visual-ux/EnrollmentRequestsPage.tsx:9-14`, whose comment claims it is "exactly as src/App.tsx builds it". Why: the shipped page has no h1 and no explanation, and the review evidence for it was not the real page (a harness that adds content hides the defect it should show). Fix: in `App.tsx`, wrap the manager in `Page` + `PageHeader eyebrow="People" title="Enrolment requests" description="Classes families have asked to join. Approving enrols the child from today."`; then make the preview file import that page instead of re-drawing it. Files: `App.tsx` (lead), `preview/visual-ux/EnrollmentRequestsPage.tsx` (QA harness owner).

**[Minor] m1. Section headings are squeezed beside their action at 375 px** - admin-reception-375.png y~390-690; `src/components/aurelia/Section.tsx:42-60`. The text block is `min-w-0 flex-1` and the action `shrink-0`, so `flex-wrap` never wraps: the heading shrinks to ~110 px. This affects every Section with an action button. Fix: give the text block `basis-full sm:basis-auto` (or `min-w-[16rem]`) so the action drops under it on a phone, full width. File: `Section.tsx` (primitive owner, the lead).

**[Minor] m2. Reception item title squeezed by its status badge at 375 px** - admin-reception-375.png y~720-880 (title three lines, meta five). Fix: on a phone put the status badge in the description line or under the title (RowItem `trailing` hidden below `sm`), not beside it. File: `ReceptionTab.tsx`.

**[Minor] m3. Level Defence: the level Select cannot hold its placeholder, and "0" reads as a score** - `LevelDefenseTab.tsx:243` (`w-28`), all three screenshots; `:281-288` bare count under "Test results". Fix: `w-32` and `whitespace-nowrap` on the trigger, or placeholder "Set"; header "Standardised results" and show "None" for 0, "1 result · latest A2" otherwise. Also spell "standardised" one way (`:327` vs `:492`) and say why the switch is disabled ("Set a level first", next to the disabled switch). File: `LevelDefenseTab.tsx`.

**[Minor] m4. Discard of a level draft is one click** - `CefrDraftsCard.tsx:167`. A destructive action without a named confirmation (house rule 9); undo is not offered. Fix: a small confirm "Discard the assistant's B1 draft for {name}? Nothing was shared; the draft cannot be brought back." Also the approve failure shows twice (inline `role="alert"` and the `onError` toast, `:106, :202-206`): drop the toast while the dialog is open. File: `CefrDraftsCard.tsx`.

**[Minor] m5. Assignments caption now contradicts the hook** - `AssignmentsOverview.tsx:252-255` says a refused part "comes back empty rather than as an error"; since 9af7aa34 any read error fails the page (`useAssignmentAnalytics.ts:98-101`). What remains true is that RLS filters rows silently and that PostgREST caps a read at its row limit (the homework and point reads are unbounded selects). Fix: "Figures come from one read. Rows you are not allowed to see are left out without an error; open the class to be sure." File: `AssignmentsOverview.tsx`.

**[Minor] m6. A dry run treats an unreadable file differently from a real run** - `DataTab.tsx:230-233`. Fix: run `readImportFile` for both modes; on a problem show the same ErrorState; only then send the dry run. File: `DataTab.tsx`.

**[Minor] m7. Missing eyebrows on Level defence and Journal** - admin-level-defence-1280.png top; `LevelDefenseTab.tsx:325`, `AdminJournalViewEnhanced.tsx:151`. Every other page in these packages carries its menu group. Fix: `eyebrow="Learning"`. Files: those two.

**[Minor] m8. The assistant panel opens at 420 ms and ignores the app's Off level** - `AssistantLauncher.tsx:75` (`animate-hec-in`, `--hec-dur-3`). Fix: open with `duration-hec-overlay` (280 ms), and skip the class when `useMotionLevel() === "off"` (calm: opacity only). File: `AssistantLauncher.tsx`.

**[Minor] m9. One `loading` flag for four tools on Data** - `DataTab.tsx:143`. Running the integrity scan relabels "Download JSON file" to "Working..." on the other tab and disables import. Fix: one flag per tool. File: `DataTab.tsx`.

**[Minor] m10. Vietnamese on the feedback form is not marked as Vietnamese** - `ReceptionFeedback.tsx:56, 88, 101, 106, 111, 116, 124, 130, 134, 142` lack `lang="vi"` (only `:159` has it). Fix: add `lang="vi"` to each Vietnamese line. File: `ReceptionFeedback.tsx`.

**[Minor] m11. Date helpers multiplied** - five local or package helpers for "27 Nov 2026" (see interface 1, Consistency); Activity omits the year. Fix: one `houseDate()` in `src/lib/date` used by all; Activity shows the year when it is not the current one. Files: the five listed (consolidation register).

Not a page fault: "Your sign-in settings could not be loaded" on admin-account-1280.png y~786 is the preview fake failing `getStatus`; the ErrorState is the correct rendering of it. The "C(" initials and the grey "Install" bar in the sidebar are the shell's, outside these packages. The floating classroom-tools button touches the last row's Manage button at 1280 (y~1330); the shell owns it.

## Genuinely good, keep it

- The import confirm is now a faithful description of what the server will do, built from the function's own list, and refuses a file it cannot read before anything is sent.
- `levelDefenseLabels.tsx`: one small module that decides what each kind of level looks like, used everywhere, with a key in words. The success tone means "a teacher approved it" and nothing else.
- Approve is a real decision: full name, level, the chart date the rpc will actually use, the teacher's override named, "Not yet" focused, failure kept in the dialog.
- The sync card reads the function and says exactly what it does, including deletions, and found and fixed the always-0 "Created" bug.
- Failed reads that used to look like nothing now say so: sign-in settings, the repair tool's child list, demo status (with the form still usable), assignment analytics.
- The feedback form on a shared tablet now starts clean for the next person, and the Send button stays reachable above a phone keyboard.
- The launcher follows the child's age, not the look; the picker can be left by a family without storing anything.

## Could not judge

- Not captured: Data tabs other than Export and import; Sign-in accounts and Administrators at any width; Account, Data, Activity and Automation at 375 px; the Reception Feedback and Screen tabs and the item dialog; access cards; Stars Sync; attendance repair; assignments overview, journal and the gallery; the child picker, the switcher, announcements and the assistant panel; every dialog (import, sync, approve, bulk, token). Judged from code only, and scored no higher than 3 where the score depends on seeing them.
- No dark-mode capture of any of these screens.
- Motion judged from code, not seen (reduced motion forced).
- Whether the old test-admin account exists or still holds admin in production (needs the database).
- Whether PostgREST's row cap truncates the assignment analytics reads on the live data (depends on the project's max-rows setting and the data size).

## What it would take to reach the bar (90, no category under 4)

Interface 1 (Account, users, data):
- Functional 3 -> 4: M1 (honest toast on partial import), m6 (one file check for both modes).
- Responsive 3 -> 4: capture Data (each tab), Sign-in accounts and Account at 375 px and fix what shows; the "More" menu row form must keep 44 px targets.
- Consistency 3 -> 4: one house date helper (m11); move the Approvals inbox to `ConfirmDestructiveDialog`.
- Then to pass 90, two categories must reach 5: Visual (a Data page that answers "when was the last backup?" from the audit log it already writes) and Hierarchy are the realistic ones.

Interface 2 (Reception, feedback, requests, cards):
- Visual and Responsive 3 -> 4: m1 (Section wraps its action on a phone), m2 (badge off the title line), a scroll cue or wrap for the tab strip at 375.
- Navigation and Accessibility 3 -> 4: M5 (a real PageHeader with an h1 on the requests page, and a preview that renders the real page); m10 (`lang="vi"`).
- Capture the Feedback and Screen tabs and the access-card issue flow at 375.

Interface 3 (Automation, repair, Stars):
- Hierarchy and Functional 3 -> 4: M3 (one schedule tool, or both described truthfully) and M4 (generator counts).
- Responsive 3 -> 4: capture Schedule, Tuition and Attendance tabs and the repair result at 375.
- Consistency 3 -> 4: one report component for the one function; Stars Sync's inner sections onto `Surface` / `StatusBadge`.

Interface 4 (Assignments, journal, Level Defence, gallery):
- Functional 3 -> 4: M2 (throw on the four swallowed reads); m5 (caption).
- Visual 3 -> 4: m3 (Select width, the "0" figure, a reason beside a disabled switch, a visible off track).
- Consistency 3 -> 4: m7 eyebrows, one spelling, one date helper; m4 discard confirm.
- Capture the Manage dialog with a case, an audit and a draft, the approve dialog, the gallery and the overview.

Interface 5 (Picker, announcements, assistant):
- Visual and Responsive 3 -> 4: capture the picker (family, long names), the switcher at 375, each announcement type above the student and family bottom bars, and the panel open on a phone; unify the `--hec-bottom-bar` fallbacks.
- Animation 3 -> 4: m8 (overlay token, Off honoured).
- Settle with the lead whether a family's launcher should follow its children's bands (check e).
