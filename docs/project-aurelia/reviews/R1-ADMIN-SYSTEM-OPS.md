# R1-ADMIN-SYSTEM-OPS: independent review

Packages: ADM-SYSTEM (`aurelia/adm-system`, base 6aacc205), OPS (`aurelia/ops`, base b881ee85), ADM-TEACHING without the class sub-screens (`aurelia/adm-teaching`, base b38d1a50), FAM-SHELL (`aurelia/fam-shell`, base 431c410d). All four branches are merged into the reviewed HEAD (5a0ea770). Read-only review: no database or network service was queried, nothing was run.

## Verdicts

- Account and security, admin users and data tools: **75/100 - NEEDS REFINEMENT**
- Reception, public feedback form, enrolment requests and access cards: **70/100 - NEEDS REFINEMENT**
- Automation, attendance repair and Stars Sync: **70/100 - NEEDS REFINEMENT**
- Assignments overview, journal, Level Defence and student-work gallery (admin): **55/100 - NEEDS REFINEMENT**
- Child picker, announcements and the assistant panel: **70/100 - NEEDS REFINEMENT**

Security-sensitive calls: none of the calls named in (a) changed. The one serious security problem (finding 1) is pre-existing and was kept on purpose.

## Scoring

### 1. Account and security, admin users, data tools

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | admin-account-1280.png: calm reading column, but two sections say their purpose twice (Sign-in security at y~628 and ~670; School payment details at y~1038 and ~1080), and the field labels are in Title Case ("Organization Name", "Bank Name") next to sentence-case headings |
| Information hierarchy | 15 | 4 | Profile, then sign-in, then payment details is the right order; the device-removal and QR-removal confirms name the thing |
| Animation (from code) | 15 | 3 | No motion added beyond the Page arrival; nothing to praise or fault. Motion judged from code, not seen |
| Functional completeness | 15 | 3 | Bank-details failed read now refuses to show a blank form (good), but the import confirm cannot count the app's own export file (finding 2) and the import result's label follows the checkbox, not the run (finding 3) |
| Navigation | 10 | 3 | Data has two account lists ("Student and parent logins" and "Admin accounts") reading the same function, and a raw "Activity log" beside the Activity page |
| Responsive | 8 | 3 | Not captured at 375 px; Users rows carry four worded buttons each (`UsersManager.tsx` row actions), which will wrap into a block per row |
| Accessibility | 7 | 4 | Worded buttons with sr-only account names, `role="status"` / `role="alert"` on save lines |
| Performance | 5 | 4 | Dialogs in `UsersManager` now mounted once instead of four per row |
| Consistency | 5 | 3 | `ConfirmDestructiveDialog` used throughout, but the Approvals inbox and admin-users dialog keep older `AlertDialog`s alongside |

Points: 12 + 12 + 9 + 9 + 6 + 4.8 + 5.6 + 4 + 3 = **75.4**

### 2. Reception, feedback form, enrolment requests, access cards

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | admin-reception-1280.png: the item thumbnail prints the word "Announcement" in a 64 px box and it spills into the title (x~293-381, y~548); admin-requests-1280.png uses a different, smaller page header than every other admin page |
| Information hierarchy | 15 | 4 | Reception tabs by job (On the screen / Feedback / The screen and its link); requests table answers "what needs a decision" |
| Animation (from code) | 15 | 3 | No new motion; upload progress is words, not animation. Motion judged from code, not seen |
| Functional completeness | 15 | 4 | Four native `confirm()`s replaced by named confirms; access-card re-issue now warns that the old card dies (true: `manage-student-access` revokes live codes) |
| Navigation | 10 | 3 | Reception has no eyebrow (other system pages do); requests page header still says "nothing is listed below" while the list now shows an empty state |
| Responsive | 8 | 4 | feedback-375.png: one column, 48 px fields, chips wrap cleanly; admin views not captured at 375 |
| Accessibility | 7 | 4 | Feedback labels bound with `htmlFor`, `aria-pressed` on stars and chips, `role="alert"` on failure |
| Performance | 5 | 4 | Unchanged reads |
| Consistency | 5 | 3 | Reception row buttons: two outline and one ghost "Delete" in the same row (y~605) |

Points: 12 + 12 + 9 + 12 + 6 + 6.4 + 5.6 + 4 + 3 = **70.0**

### 3. Automation, attendance repair, Stars Sync

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | admin-automation-1280.png: "Schedule status" is a serif h3 card-inside-a-collapsible-card, larger than the sans title of the collapsible that holds it (y~485 vs ~627) |
| Information hierarchy | 15 | 4 | Grouped by what tools change (Schedule / Tuition / Attendance / Approvals / Points), one sentence each; "This page keeps no run history" is honest |
| Animation (from code) | 15 | 3 | None added. Motion judged from code, not seen |
| Functional completeness | 15 | 4 | Attendance repair is now properly two-step and drops a stale dry run; but "Check status" writes lessons (finding 5) |
| Navigation | 10 | 4 | Five plain tabs; Stars "Tools" renamed "Link children" |
| Responsive | 8 | 3 | Not captured at 375; repair result has a RowList form in code |
| Accessibility | 7 | 4 | Labels bound (`ar-student` etc.), result in `role="status"`, refusal in `role="alert"` |
| Performance | 5 | 4 | No change in reads |
| Consistency | 5 | 3 | Stars Sync's four inner sections (2,000 lines) are still on the old cards and `Badge`s; only the frame moved |

Points: 12 + 12 + 9 + 12 + 8 + 4.8 + 5.6 + 4 + 3 = **70.4**

### 4. Assignments overview, journal, Level Defence, student-work gallery

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 2 | admin-level-defence-1280.png: the table is wider than its container at 1280 px and the Manage buttons are cut at the right edge (x~1215); child names break one word per line (y~590-680); status pills wrap to three lines ("No / level / yet"); dates split mid-ISO ("2026- / 06-01") |
| Information hierarchy | 15 | 3 | Filters and live count are right, but the most useful column (defence state) is a squeezed pill |
| Animation (from code) | 15 | 3 | None added. Motion judged from code, not seen |
| Functional completeness | 15 | 3 | Bulk open/close now confirmed with the count; the draft and approve wording the brief required was left in `CefrDefensePanel` / `CefrDraftsCard` unchanged (finding 7) |
| Navigation | 10 | 3 | Assignments "Details" keeps four old views under the new table |
| Responsive | 8 | 2 | Overflows at desktop width already; phone not captured |
| Accessibility | 7 | 3 | The off-state switch is near-invisible on paper (y~602), its state carried by the word beside it |
| Performance | 5 | 4 | `standardizedCount` derived from rows already read |
| Consistency | 5 | 3 | Gallery still uses legacy `Badge` with lower-case raw statuses (`StaffWorkGallery.tsx:219` `i.status.replace(/_/g, " ")`) |

Points: 8 + 9 + 9 + 9 + 6 + 3.2 + 4.2 + 4 + 3 = **55.4**

### 5. Child picker, announcements, assistant panel

| Category | Wt | Rating | Evidence |
|---|---|---|---|
| Visual craftsmanship | 20 | 3 | Not captured; from code the picker is a calm dialog with full names, the answer bubble a dashed sunken box |
| Information hierarchy | 15 | 4 | Picker no longer blocks the family home; each answer named |
| Animation (from code) | 15 | 3 | Chat messages animate with framer-motion `initial={ { opacity: 0, y: 6 } }` (`AssistantChat.tsx:354`) and follow only the OS reduced-motion setting via `MotionConfig`, not the app's Calm / Off (`useMotionLevel`), unlike `ProposalCard` beside it. Motion judged from code, not seen |
| Functional completeness | 15 | 4 | Failed send keeps the text and offers Retry; IME Enter does not send |
| Navigation | 10 | 4 | Switcher names the child in full and marks "Viewing" in words |
| Responsive | 8 | 3 | Not captured; the sticky-header announcement still covers the shell header (package's own note) |
| Accessibility | 7 | 3 | The word "AI" on each answer is `aria-hidden` (finding 10); the panel is `role="dialog"` but focus does not move into it on open |
| Performance | 5 | 4 | No new queries |
| Consistency | 5 | 4 | Copy keys in `family.ts` with Vietnamese drafts |

Points: 12 + 12 + 9 + 12 + 8 + 4.8 + 4.2 + 4 + 4 = **70.0**

## Verified in code

**a. Security-sensitive calls byte-identical: YES, no difference found.**
- Create admin: `manage-admin-users` `{ action: "create", email, password }` (`AdminUsersManager.tsx:129`) unchanged; only `setCreateOpen(false)` added after success. Role is never read from metadata here; the server's approval gate (`manage-admin-users/index.ts:215-243`) is untouched.
- Promote / revoke: `{ action: "promote", userId }` and `{ action: "revoke", userId: selectedUser }` unchanged; revoke now runs from `ConfirmDestructiveDialog onConfirm={handleRevoke}` (was `AlertDialogAction onClick={handleRevoke}`): same click count (two). `requestApproval("settings", "grant_admin_role", ...)` unchanged.
- `UsersManager`: role values and the four role `SelectItem`s identical; `openRole/openEdit/openLink` set `selectedUserId` before the shared dialog (`UsersManager.tsx:292-307`), so the dialog mounted once cannot act on the wrong row; delete still two clicks.
- Passkey / passcode: `enrolPasskey`, `forgetPasskey`, `setPasscode` unchanged; device removal went from one click to two (confirm naming the device), and the "set a passcode first" guard (`canRemoveDevice`) still disables the button.
- Unlock gate: only `role="status"`, padding and the busy label changed (`AdminUnlockGate.tsx` diff, 8 lines); `refresh`, fail-open, lockout and the unlock calls untouched. Not easier to pass or dismiss.
- Bank details: `bank_info` upsert, `qr-codes` upload/remove unchanged; a failed read now shows `ErrorState` instead of a blank form Save could write (safer).
- Reception display token: `save.mutate({ display_token: newToken() })` moved from `confirm()` into the dialog's `onConfirm`; same call, still confirmed. Copy/show unchanged.
- Access cards: `manage-student-access` search/status/issue bodies unchanged; issuing over a live code now asks first (safer). Revoke action is not called from this screen (as before).
- Demo access: `manage-demo-student` status/set_password/disable unchanged; disable now confirmed.

**b. "Use Test Admin": YES it exists, pre-existing, serious.** `AdminUsersManager.tsx:228-232` fills the create form with `test@admin.com` and the password `[removed]`, kept in the source and therefore in the public JS bundle; the button sits beside "Create administrator" in the new dialog (`:373`). It is in `a553c4d7` and dates from `a4ba8786` (12 Oct 2025). Migration `20251012052116` deletes a role row for user `7f7cb9d5-...` described as test@admin.com, so that account very likely exists in production; whether it still holds the admin role with that password could not be checked (no database access). With two-administrator approval on, `create` is refused server-side, which limits new creations but does nothing about an existing account. See finding 1.

**c. Data tools and bulk writes: PARTLY.** Export and integrity scan only read (unchanged). Import: dry run still goes straight through with `{ ...data, dryRun }`; with dry run off it now asks first (safer). BUT the counts are not read correctly: `describeImportFile` (`DataTab.tsx:46-58`) counts top-level arrays, while the app's own export is `{ exported_at, tables: { ... } }` (`admin-data-export/index.ts:50-60`), so for a real export it finds no arrays and says "The file's contents could not be counted", and for any file it would list tables the server skips (`NOT_IMPORTABLE`) as if they were imported. No bulk write went from two clicks to one: Reception deletes, TV off, token, demo off, enrolment decline, quest delete, device removal, QR removal, re-issue, Level Defence bulk all gained a step; promote, row-level Level Defence switch/select and gallery approve/take-down are one click as before.

**d. Attendance repair: YES, with one overclaim.** Dry run `callRepair(true)` first; apply is a separate button stating the count, then a confirm with child, class, range, status and the same count, calling `callRepair(false)` (`AttendanceRepairTool.tsx:300-334`); every input goes through `changed()` which drops the dry run. Proof refusals arrive in words in a `role="alert"` box ("Refused: the register shows this child was in the room ... remove the mistaken points award first", `:233-245`). Overclaim: the confirm says "exactly the N listed in the dry run", but apply re-sends the inputs, not the listed lessons, so the server writes whatever is missing at that moment (finding 8). Pre-existing: switching student keeps the previous `selectedClass` (`:44-50`).

**e. Stars Sync: YES.** Only the frame, error state and a tab label changed (`StarsSyncTab.tsx` diff). Paste-link choices default to `NONE` ("Not yet", `:1064`), `pendingPairs` excludes `NONE`, links are written only on the button; localStorage keys hold section names and stars ids (`hec.stars.section.v1`, `hec.stars.link.checked.v1`), never names. `stars/*` files unchanged.

**f. Reads that now throw: YES distinguishable; no screen that worked is blocked without reason.**
- Enrolment requests (`EnrollmentRequestsManager.tsx:30-41`): `if (error) throw error` -> `ErrorState` "This is a failed read, not an empty list"; empty -> "No request is waiting". The table exists in migrations and types, so a schema miss is not expected.
- Wallet cash (`StudentWallet.tsx:44-55`): failed read -> `ErrorState` + Retry instead of 0. It hides the Withdraw / Deposit buttons until the read works, which is correct for Deposit (cash-limited). The pending-count read still swallows errors to 0 (`:57-68`).
- Ledger: already threw before this package (`git show b881ee85` line 40); now rendered as `ErrorState` + Retry instead of an empty list.
- Demo access status: always threw; it is now read (`isError`), so a failed read no longer shows "Disabled". Side effect: the set-password form is hidden while the status read fails, so an admin cannot re-enable demo during that failure (minor, finding 13).

**g. Public feedback form: YES.** Route `/feedback` outside sign-in (`App.tsx:182`); insert payload keys, `slice(0, 1000)` and no `.select()` unchanged (`ReceptionFeedback.tsx:41-44`); `mayShow` still defaults to false; consent sentence unchanged in substance with one added clarifying sentence in both languages ("If you leave this empty, only the centre reads your message"). Thank-you only after `insert` returns without error; on failure `sendFailed` keeps every field and the button reads "Try again / Thử lại". Pre-existing: "Send another" keeps the previous sender's name, contact and consent tick (finding 12).

**h. Assistant panel: PARTLY.**
- `functions.invoke("chat", { body: { messages, context: { path, search, selected_student_id } } })`, `persist`, `confirmProposal` (`applyProposal`), `changeProposal`, `cancelProposal` are outside every hunk of `AssistantChat.tsx`: byte-identical. Undo is not in the panel. Nothing lets the chat apply or undo by itself; the Cancel button now takes focus (safer).
- Every answer has "Assistant · AI" above it, but "· AI" is `aria-hidden` (`AssistantChat.tsx:362-364`), so for a screen reader the answer is labelled only "Assistant" (finding 10).
- Early band: NO in one case. The launcher hides when `band === "early"` (`AssistantLauncher.tsx:44`), but `band` is the band after the child's Look choice: `look === "classic" ? NEXT_BAND[natural.band]` (`useAgeBand.tsx:164`, early -> young). An early-band child who picks Classic in `LookChoice` gets the assistant (finding 6).
- Failed send keeps the text: YES (`:245-248`).

**i. Child picker: YES.** No date of birth in the picker or the switcher (DOB lines removed from `ProfileSwitcher`); returns null on `/family/dashboard`; storage is still only `setStudentId` -> `localStorage["selected_student_id"]` (`StudentProfileContext.tsx:21-30`, untouched); the list is `loadMyStudents(queryClient, user.id)` unchanged, so a family can only pick its own children (RLS-scoped as before). The picker elsewhere still cannot be dismissed, as before.

**j. Level Defence: PARTLY.** Bulk open / close confirm names the count ("Let N children defend their level?", `LevelDefenseTab.tsx:455-484`) and says what reaches the child and family only after approval. One sentence above the Manage panels says estimates and drafts are the assistant's (`:494`). But inside those panels nothing changed: `CefrDefensePanel.tsx:47-48` shows the combined case as a green "Defended · B1" badge and the test's estimate as a badge, styled like an approved result; the table's defence-state pills use `success` tone for "Defended" / "Evidence supports" (`:87-89`) before any teacher approved; and `CefrDraftsCard.tsx:151` "Approve B1" publishes to the chart, the child and the family in one click, saying so only in the toast afterwards (`:90`). Nothing reaches a child before approval: YES, no read or write path changed.

## Findings

1. **[Blocker] A one-click admin account with a password published in the bundle** - `src/components/admin/AdminUsersManager.tsx:228-232` and `:373-375` ("Use Test Admin": `test@admin.com` / `[removed]`); migration `supabase/migrations/20251012052116_...sql` shows that account was created in production. Pre-existing since 12 Oct 2025, kept by ADM-SYSTEM knowingly. Why: anyone who reads the public JS sees the password; if `test@admin.com` still holds the admin role, it is a full admin login to a live system with children's records, and the button invites making another. Fix: delete `handleCreateTestAdmin` and the button; the owner checks in the SQL editor whether `test@admin.com` exists in `auth.users` and what `user_roles` it holds, and deletes or blocks it (or at least revokes admin and rotates its password). File: `AdminUsersManager.tsx` (owner: SQL editor).

2. **[Major] The import confirmation cannot count the app's own export file, and would name skipped tables as imported** - `src/components/admin/tabs/DataTab.tsx:46-58` reads top-level arrays; exports are `{ exported_at, tables: {...} }` (`supabase/functions/admin-data-export/index.ts:50-60`). Why: the one safety step added for a real import says "could not be counted" for every genuine backup, and for a flat file it would list enrolments / attendance as if they will be written although the server skips them (`NOT_IMPORTABLE`). Fix: read `parsed.tables ?? parsed`; list the importable tables (`families, students, teachers, classes, bank_info` - take the list from the function) as "will be written" and the rest as "in the file, not imported"; better still, run the server's dry run first and show its `counts` / `not_imported` in the confirm. File: `DataTab.tsx`.

3. **[Major] After a real import, ticking "Dry run" relabels the result as "nothing was changed"** - `DataTab.tsx:270-273` uses the live `dryRun` checkbox to title `importResult`. Why: an admin who imported and then re-ticks the box sees "What the dry run found (nothing was changed)" over a result that did change records. Fix: store the mode with the result (`setImportResult({ result, dryRun })`) and title from that; clear the result when the box changes. File: `DataTab.tsx`.

4. **[Major] Level Defence table overflows and cuts its main action at desktop width** - admin-level-defence-1280.png: Manage buttons clipped at x~1215, names one word per line, three-line status pills, split ISO dates. Why: the primary per-row action is partly off-screen and the state column is unreadable at the width most admins use. Fix: give Child a `min-w-[12rem]`, put the classes on one line under it, drop the separate "Defence state" pill column into the Defence cell (switch + word + state), format dates with the house short date (`27 Nov 2026`) and keep them `whitespace-nowrap`, make status badges `whitespace-nowrap`; switch to the `RowList` form below `xl` if it still does not fit. File: `src/components/admin/tabs/LevelDefenseTab.tsx`.

5. **[Major] "Check status" writes lessons** - `src/components/admin/ScheduleStatusCard.tsx:58-66` invokes `schedule-sessions` (which inserts and normalises sessions, `supabase/functions/schedule-sessions/index.ts:563`) from a button labelled "Check status" with no confirmation; the card's sentence admits "Running the check can create lessons that are missing" (admin-automation-1280.png y~680). Why: a "check" verb on a write breaks "every consequence stated before the click"; lessons decide bills and pay. Fix: label it "Create missing lessons and report" (or similar) with the month named, behind a confirm stating it may create lessons; or, if the function supports it, add a read-only mode and keep "Check status" for that. Files: `ScheduleStatusCard.tsx` (and the function if a read mode is added).

6. **[Major] An early-band child gets the assistant by choosing the Classic look** - `src/components/chat/AssistantLauncher.tsx:44` tests `band`, which `useAgeBand.tsx:164` shifts up one band for `look === "classic"`. Why: the package's own rule (no typed AI chat for the early band) is bypassed by a setting the child controls. Fix: test `natural.band === "early"` (with `natural.known`). File: `AssistantLauncher.tsx`.

7. **[Major] AI estimates still look like approved results; Approve publishes in one click** - `src/components/cefr/CefrDefensePanel.tsx:47-48, 343-345` (green "Defended · B1", "Estimate: A2" badges), `LevelDefenseTab.tsx:87-89` (success tone for "Defended" / "Evidence supports"), `src/components/cefr/CefrDraftsCard.tsx:151` ("Approve B1", one click; consequence only in the toast at `:90`). Why: the brief requires drafts labelled as drafts, never styled like an approved level, and an unmistakable approve. Fix: in both cefr files, prefix model figures with "Assistant's estimate (draft)" in a neutral dashed chip, never success/danger tones; make the button "Approve B1 for the growth chart" and confirm with "B1 goes on the growth chart and is shown to {child} and the family"; use neutral tones in the table for states that are not teacher-approved. Files: `CefrDefensePanel.tsx`, `CefrDraftsCard.tsx` (owned outside these packages: route to their owner), `LevelDefenseTab.tsx`.

8. **[Minor] The repair confirm promises "exactly the N listed"** - `AttendanceRepairTool.tsx:326`. Apply re-sends the inputs, so the server writes what is missing at apply time. Fix: "the N listed in the dry run, unless the register changed since"; or send the listed session ids if the function accepts them. Also clear `selectedClass` when the student changes (`:44-50`, pre-existing). File: `AttendanceRepairTool.tsx`.

9. **[Minor] Enrolment requests page still carries a false sentence and its own header** - admin-requests-1280.png y~135 "When no request is waiting, nothing is listed below"; `src/App.tsx:98-118`. Fix: `Page` + `PageHeader title="Enrolment requests"` with an eyebrow, drop the last sentence. File: `App.tsx` (lead).

10. **[Minor] The AI label is hidden from screen readers** - `AssistantChat.tsx:362-364` (`<span aria-hidden>· AI</span>`). Fix: remove `aria-hidden`, or give the label text "Assistant (AI)". Also move focus into the panel on open (`AssistantLauncher.tsx`, `role="dialog"` without focus management), and run message entrances through `useMotionLevel` like `ProposalCard`. Files: `AssistantChat.tsx`, `AssistantLauncher.tsx`.

11. **[Minor] Reception item thumbnail text spills into the title; row buttons of three weights** - admin-reception-1280.png x~293-381 y~548; `ReceptionTab.tsx:239-240` prints `kindLabel.split(" ")[0]` in a 64 px box and repeats it in the description; "Delete" is ghost beside two outline buttons. Fix: an icon per kind in the box (as for video), no word; make Delete `variant="outline"` (or `destructive-quiet`). Add the "Front desk" eyebrow like the other system pages. File: `ReceptionTab.tsx`.

12. **[Minor] "Send another" keeps the previous sender's consent, name and contact** - `ReceptionFeedback.tsx` (Send another resets only message and rating). Pre-existing. On a shared reception tablet the next person inherits a ticked "may show my words and name". Fix: reset `name`, `contact`, `mayShow` and `relation` too. File: `ReceptionFeedback.tsx`.

13. **[Minor] Demo access hides the password form while the status read fails** - `DemoAccessManager.tsx` render branch `isError ? <ErrorState/> : form`. Fix: keep the form below the error (setting a password does not depend on the status read). Also "Readable but unguessable" overstates `suggest()` (8x8x9000 combinations, `Math.random`). File: `DemoAccessManager.tsx`.

14. **[Minor] Repeated descriptions on Account and security** - admin-account-1280.png y~628/670 and ~1038/1080; `AccountInfoTab.tsx` Section descriptions plus the `<p>` inside `AdminSecurityCard` / `AccountInfoManager`. Fix: delete the inner `<p>` in both components; sentence-case the bank field labels. Files: `AdminSecurityCard.tsx`, `AccountInfoManager.tsx`.

15. **[Minor] Two lists of every account in Data** - `DataTab.tsx` tabs "Student and parent logins" (`UsersManager`) and "Admin accounts" (`AdminUsersManager`) both list all users from `manage-admin-users`. Fix: one "Sign-in accounts" table with a role filter; keep the admin create/promote actions on it. File: `DataTab.tsx` (consolidation register).

16. **[Minor] Assignments "waiting" and "oldest waiting" use different definitions** - `AssignmentsOverview.tsx:58, 69`: waiting = all submissions minus graded (any other status counts), oldest = status `submitted` only. Fix: count `status === "submitted"` for both. File: `AssignmentsOverview.tsx`.

17. **[Minor] Gallery badges are legacy and raw** - `StaffWorkGallery.tsx:217-222` (`Badge`, `i.status.replace(/_/g, " ")` lower case). Fix: `StatusBadge` with worded states. File: `StaffWorkGallery.tsx`.

18. **[Minor] Automation nests a serif card heading inside a sans card** - admin-automation-1280.png y~485/627. Fix: drop `ScheduleStatusCard`'s own `Section` title when mounted inside "Schedule generation", or lift it out as a sibling section. Files: `ScheduleStatusCard.tsx`, `AutomationTab.tsx`.

19. **[Minor] Dead code** - `AttendanceRepairTool.tsx:141` `handlePreview` unused (status file admits it). Remove.

Data note, not a page fault: the avatar initials "C(" (admin-account-1280.png, sidebar) come from the made-up name "Cô Nguyễn Thị Lan (admin)"; `initialsOf` in `useIdentity` could skip non-letters, but that file is outside these packages.

## Genuinely good, keep it

- Every native `confirm()` and one-click destructive action in Reception, enrolment decline, demo off, device removal, QR removal and access-card re-issue is now a named `ConfirmDestructiveDialog`, and none of the underlying calls moved.
- `AccountInfoManager` no longer offers a blank form that Save would write over the school's bank details after a failed read.
- Attendance repair: dry run, numbered apply, inputs drop the dry run, proof refusals in words.
- Failed reads that used to read as "none" or "0" (enrolment requests, demo status, wallet cash, schedule check, assignments) are now distinguishable.
- The feedback form: bound labels, Vietnamese beneath, kept text on failure, thank-you only after the server.
- The child picker no longer shows dates of birth and no longer blocks the family home; the assistant's calls are untouched and Cancel takes focus.

## Could not judge

- Not captured: Data tabs other than Export and import (integrity, logs, logins, admin accounts, demo), the Users table at 375 px, Announcements, XP settings, Approvals and Bulk dates, Reception Feedback and Screen tabs and the item dialog, access card issue flow, Stars Sync, attendance repair, the wallet, assignments overview, journal, student-work gallery, the child picker, switcher, announcements and the assistant panel. Judged from code only.
- No admin screen at 375 px and no dark-mode capture: phone and dark mode for these screens are not judged beyond code.
- Motion judged from code, not seen (screenshots force reduced motion).
- Whether `test@admin.com` still exists or holds admin: needs the database, which this review may not query.
- `parent-videos-375.png` belongs to no package under review; it renders cleanly and was not scored.
