Where I am / next step: Round 3 (aurelia/adm-sys-r3, base d6a3f30e) committed, see "Round 3" at the end; written, not run. Next: the lead type-checks and renders the states listed under Round 3 > Needs the lead. Earlier: Round 2 (aurelia/adm-sys-ops-r2) committed, see "Round 2" at the end; written, not run. Round 1 note follows. Every file in the package is restyled and committed on aurelia/adm-system; nothing has been run. Next: the lead type-checks and looks at /admin?tab=account, ?tab=data, ?tab=announcements and the Automation tab (approvals, bulk dates, XP) at 375 / 768 / 1280 px.

# ADM-SYSTEM status (written, not run)

## Screens, tabs and dialogs

| Screen | What was wrong | What I changed | 4 states | Phone form | Left |
|---|---|---|---|---|---|
| Account and security (`tabs/AccountInfoTab.tsx`, `/admin?tab=account`) | Three cards of equal weight, no page header | `Page` (reading) + `PageHeader`; three `Section`s: My profile, Sign-in security, School payment details | yes (each part owns its own) | yes | - |
| My profile (`AdminProfileCard`) | Card inside a page, bare loading text, error only a toast | Plain body inside the section, `SkeletonRows`, "Saving..." / "Not saved: reason" line beside Save (toast kept) | yes / n/a / n/a (a write) / yes | yes | - |
| Sign-in security (`AdminSecurityCard`) | Icon-only remove with a `title` reason, no confirm | Worded "Remove" button per device; removal behind `ConfirmDestructiveDialog` naming the device; the "set a passcode first" reason is visible text; passcode error shown under the form | yes (skeleton) / yes (no devices) / toasts (as before) / yes | yes | The status read has no error state: `getStatus` failure is only the query's `isError`, which the card never read; left as it was |
| School payment details (`AccountInfoManager`) | Spinner only; a failed read showed an empty form that Save would write over | `SkeletonRows`; `ErrorState` with Retry when the read fails; labels above fields; `tabular-nums` and `inputMode="numeric"` on the account number; the existing QR preview kept; QR removal worded and confirmed; "Saved." / "Not saved: ..." beside Save | yes / n/a / yes / yes | yes | - |
| Admin users (`AdminUsersManager`) | Two cards, form always open, red filled revoke, list as bordered divs | One "New administrator" button opens the existing `Dialog` (same fields, same submit); directory as `Table` / `RowList` with role as `StatusBadge` + word; Promote and Revoke are worded; Revoke is `ConfirmDestructiveDialog` naming the account | yes / yes / yes (`ErrorState` + Retry) / yes | yes | The approval dialog for "send for approval" is unchanged |
| Registered users (`UsersManager`, Data > Student and parent logins) | Icon-only row actions, four dialogs mounted per row, a failed read as a custom block | `Section` + `Table` / `RowList`; four worded buttons per row ("Change email", "Change role", "Link", "Delete"); the dialogs are mounted once each (same state, same handlers) and name the account; Delete is `ConfirmDestructiveDialog` naming the account; roles as `StatusBadge` + word | yes / yes / yes / yes | yes | - |
| Data tab (`tabs/DataTab.tsx`) | `PageHero`, ghost tabs, JSON dumps, import ran the moment a file was picked | `Page` + `PageHeader` + `UnderlineTabs`: Export and import, Integrity scan, Activity log, Student and parent logins, Admin accounts, Demo access; each tool has a one-sentence description of what it changes (export and scan only read); integrity summary as `StatRow`; the duplicate log is titled "Activity log (raw)" and links to the Activity tab; a real import (dry run off) asks first, naming the file and the record counts read from it; dry run still goes straight through | yes / yes / yes (log read: `ErrorState` + Retry) / yes | yes | Tabs are local state, not in the URL (no route contract changed) |
| XP settings (`XPSettingsManager`, mounted in Automation > Gamification) | Card, tiny icon buttons, silent failed reads | `Section`, `UnderlineTabs` (What earns what / Custom quests), `Table` / `RowList`, tabular points, worded Edit / Save / Cancel / Delete, quest delete confirmed by name, `ErrorState` with Retry on both reads | yes / yes / yes / yes | yes | - |
| Announcements (`AnnouncementManager`, `/admin?tab=announcements`) | Own header, motion on every row, icon-only actions | `Page` + `PageHeader` (count, New announcement); `Table` / `RowList` (title, audience, schedule, state as `StatusBadge` + word); Enable/Disable, Edit, Delete worded; the existing dialog and its form kept, with a one-sentence description | yes / yes / yes (see Needs the lead) / yes | yes | A live preview is not added: the dialog already shows its image preview and there is none for the banner |
| Approvals (`approvals/ApprovalInbox`, `ApprovalSettingsCard`, `PendingApprovalBadge`) | Card shells, `Badge` variants, text-only errors | `Section`, `StatusBadge`, `ErrorState` with Retry, empty state "Nothing is waiting for approval", per-request preview failure also `ErrorState`; token colours; every decision button and its call untouched | yes / yes / yes / yes | yes | `AutomationTab` (not mine) still wraps them in its own AdvancedSection |
| Bulk enrolment dates (`BulkEnrollmentDateSetter`) | Said little about consequences | Opening sentence says it changes bills and asks a reason for billed months; the preview states the count and date; button reads "Set start date on N enrolments"; Cancel reads "Keep current dates"; skeleton, error with Retry and "no open enrolments" states for the preview read | yes / yes / yes / yes | yes | The result is still the server's toast text (`Updated N enrollment dates`) |
| Unlock gate (`AdminUnlockGate`) | Already on the Aurelia type | Larger padding at `sm`, `role="status"` on the checking and lockout lines, "Checking..." on the Unlock button while busy | n/a | yes | The check itself is untouched |

## Writes untouched

`git diff 6aacc205 -- <file>` was run for every file below and read: no write call, argument, order or security check appears in a removed or changed line except the cases where a handler call moved from one button to another (the handler and arguments are identical). Line numbers are in the final files.

- `AccountInfoManager.tsx`: storage upload 87, storage remove 119, `bank_info` upsert 145 (unchanged). Added only state around them.
- `AdminProfileCard.tsx`: `profiles` upsert 61, `save.mutate` 133.
- `AdminSecurityCard.tsx`: `enrolPasskey` 52, `forgetPasskey` 61, `setPasscode` 70; the remove button now opens a confirm and the confirm calls the same `removeDevice.mutate(id)` (310).
- `AdminUsersManager.tsx`: `manage-admin-users` calls 71 (list), 127 (create), 156 (promote), 204 (revoke); `requestApproval` 190. One line added after the create success toast: `setCreateOpen(false)` (closes the dialog). Revoke is called by the confirm dialog's `onConfirm={handleRevoke}`.
- `UsersManager.tsx`: `callUsersFn` 47, list 87, mutations 132-216, `requestApproval` 239, handlers 254-286, delete 607 (was the AlertDialogAction), block 639. Delete now sets `deleteFor` first and the confirm calls `deleteMutation.mutate(userId)`.
- `XPSettingsManager.tsx`: `xp_settings` update 59-70, `custom_quests` insert 82-83, delete 99-100, toggle 114-117 (unchanged); triggers at 147, 160, 207, 368, 452 (delete via confirm).
- `AnnouncementManager.tsx`: image upload 172, `update` 213, `create` 216, `remove` 228, `toggle` 260 (unchanged call; the button now reads Enable / Disable).
- `BulkEnrollmentDateSetter.tsx`: `money.runMany` 80 with `entity "enrollment"`, `op "set_start_date"`, args as before; trigger 200.
- `AdminUnlockGate.tsx`: `unlockWithPasskey` 153, `unlockWithPasscode` 180, `enrolPasskey` 224, `setPasscode` 252 (unchanged). The gate's phase logic (`refresh`, fail-open, lockout) is untouched; it is no easier to pass or dismiss.
- `tabs/DataTab.tsx`: `admin-data-export` 76, `admin-data-import` 114 (body `{ ...data, dryRun }`), `admin-integrity-scan` 157, `admin-activity-logs` 181 (all unchanged). ADDED: a real import (dry run off) is now preceded by a confirm. The file is read to count its records (read only) and `importData(file)` is the same function with the same call, run after the confirm instead of at once. A dry run still runs at once.
- `approvals/ApprovalInbox.tsx`: `approveRequest` 202, `rejectRequest` 213, `releaseOwnRequest` 220, `withdrawRequest` 227, `acknowledgeReleased` 233, `refreshApprovedBills` 241, `money_change_preview` rpc 277, `requestApproval` 279.
- `approvals/ApprovalSettingsCard.tsx`: `setApprovalSettings` 42, `requestApproval` 45.

One behaviour that is NOT byte-identical in effect: `AccountInfoManager` no longer shows the (empty-defaults) form after a failed read, so Save cannot overwrite the saved bank details with blanks after a failed load. Its upsert is unchanged.

## Defect fixes made
- `AccountInfoManager.tsx` load failure: before, the form appeared with default values (organization "Happy English Club", rest blank) and Save would upsert them; after, an `ErrorState` with Retry replaces the form until the read succeeds.
- `DataTab.tsx` import: before, choosing a file with Dry run off imported at once; after, a confirmation naming the file and its record counts comes first.

## Strings added (English / Vietnamese draft)
All screens here are staff-facing and English-only today; no `src/lib/copy/` file was appended. Drafts if wanted: "Account and security" / "Tài khoản và bảo mật", "My profile" / "Hồ sơ của tôi", "Sign-in security" / "Bảo mật đăng nhập", "School payment details" / "Thông tin thanh toán của trường", "Nothing is waiting for approval" / "Không có gì đang chờ duyệt", "Keep data as it is" / "Giữ nguyên dữ liệu".

## Needs the lead
- `useAdminAnnouncements` (`src/hooks/useAnnouncements.ts`, not mine) does not return `isError` or `refetch`. I read the same cache entry with a disabled `useQuery` for `isError` and retry through `invalidateQueries`. Cleaner: return `isError` and `refetch` from the hook.
- `AdminUsersManager` has two mounts: `tabs/DataTab.tsx` (mine, Admin accounts tab) and `src/pages/Teachers.tsx:77` (ADM-PEOPLE's "Admins" tab). Both kept. The two admin lists (`AdminUsersManager` and `UsersManager`) read the same `manage-admin-users` function: a consolidation candidate.
- Duplication to record: the raw "Activity log" in `DataTab` and the Activity tab show the same `audit_log` record. Kept, titled, linked to `/admin?tab=activity`.
- `AdminUsersManager` has a "Use Test Admin" button that fills the form with `test@admin.com` and a fixed password. The create call must stay as is; I kept the button. Consider removing it (a known password on a real admin account).
- The Approvals, Bulk Enrolment Dates and Gamification sections still sit inside `AutomationTab` AdvancedSection / SectionHeader frames (not mine); their titles now repeat inside the frame (the `Section` headings). Drop the duplicate heading when OPS restyles that tab.
- Check by eye: Data > Export and import with Dry run off and a small JSON file (the confirm text), `/admin?tab=account` device removal confirm, Users table at 375 px (four buttons per row wrap), Announcements dialog on a short screen.

## Needs backend
- None.

## Files deleted
- None.


# Round 2 (aurelia/adm-sys-ops-r2, base 59204c4f; written, not run)

Where I am / next step: round 2 committed; the lead type-checks and looks at Data (Export and import with a real export file, dry run on and off), Sign-in accounts at 375 px, Administrators, and Account and security.

## Review items (R1-ADMIN-SYSTEM-OPS)

| Item | Status | What changed |
|---|---|---|
| Major 2, import confirm | done | `DataTab.tsx` `readImportFile` reads the file the way `admin-data-import` does: rows under `tables`. The confirm names the file, lists ONLY the tables the server writes (`SERVER_IMPORTS`, copied from the function's `IMPORTABLE`, with a comment to keep them equal) with record counts, lists every other table in the file separately as "In the file, not imported", and says a class's fee is left as it is. A file that is not JSON, has no `tables` object, has a part that is not a list of records (the server would refuse the whole file) or holds none of the importable tables gets an `ErrorState` naming the file and the reason; no dialog and no import is offered. |
| Major 3, result label | done | `importResult` is `{ result, dryRun, fileName }`, set from the mode captured at the start of the run (`runWasDry`); the title reads from it, never from the checkbox. The server's answer is also written as one line per table (dry run: `counts` / `not_imported`; real: `results` imported / error / skipped), with the raw JSON under "The server's full answer". |
| Minor 14, repeated descriptions | done | Inner `<p>` removed from `AdminSecurityCard` and `AccountInfoManager`; the Section descriptions in `AccountInfoTab` carry the sentence once. Bank labels sentence case ("Organisation name", "Bank name", "Account number"). |
| Minor 15, two account lists | partly | Data tabs are now "Sign-in accounts" (every account, `UsersManager`, with a role filter and email search) and "Administrators" (`AdminUsersManager`, administrators only by default; "Show every account, to promote one" brings the others back with Promote). Not merged into one table: Promote (`action: "promote"`) and Change role (`action: "updateRole"`) are two different server actions with their own approval handling, and merging would move calls. "Activity log" is now "Raw log", last, with "Open the Activity page" as the section's action. |
| Interface 1 self-review | done | Users rows: one visible "Change role" and a "More" menu (Change email, Link to a teacher or family, Delete account...), same handlers and dialogs; house dates ("27 Nov 2026"); role filter with a filtered empty state; Select labels bound; grant / block dialogs' safe buttons worded ("Keep the current role", "Keep the account as it is"). Account: Save states its consequence before the click; the QR line says an upload reaches invoices on Save; a failed sign-in-settings read is an `ErrorState` with Retry instead of "no devices, no passcode". Device and QR removal confirms were already named; unchanged. |

## Calls untouched

`git diff 59204c4f -- <file>` was run for every file edited and its changed lines read: no write, no function call and no argument changed. The only removed line containing a call is the unused `handlePreview` in `AttendanceRepairTool` (OPS). In `DataTab` the import call `invoke('admin-data-import', { body: { ...data, dryRun } })` and the confirm's `onConfirm` are as they were; only `setImportResult`'s argument (display state) changed. In `UsersManager` every menu item calls the same `openEdit` / `openLink` / `setDeleteFor` as the old buttons; in `AdminUsersManager` `handlePromote`, `handleRevoke`, `handleCreateAdmin` and `sendGrant` are unchanged.

## Not done

- The Approvals inbox keeps its older `AlertDialog`s (consistency note in the review); not touched this round.

## Round 3 (ADM-SYS-R3, branch `aurelia/adm-sys-r3` from `d6a3f30e`; written, not run)

Against `docs/project-aurelia/reviews/R2-ADMIN-SYSTEM-OPS.md`, interface 1 (Account, admin users, data tools).

| Finding | State | Where |
|---|---|---|
| M1 real import says "Import successful" when tables failed | done | `DataTab.tsx` `readRealRun`: the answer is judged table by table (`results[table].error` / `.imported`). All written -> "Import successful"; some failed -> toast "Imported with problems" naming each table, and a warn panel (`role="alert"`, StatusBadge "Imported with problems", each table with the server's error) that stays on the page until the next run; none written -> "Import failed" toast and an ErrorState listing each table's error |
| m6 dry run of an unreadable file | done | `chooseImportFile` reads the file for both modes; a problem gives the same ErrorState ("... was not imported. ... Nothing was sent") and nothing is sent |
| m9 one busy flag for four tools | done | `exporting`, `importing`, `scanning`, `logsLoading`; each button and the file input read only their own |
| R1 #15 two account lists | done as "one coherent page", not merged | Merging would move calls between two components (Promote / Revoke vs Change role / Delete, all `manage-admin-users`), so not merged. Both are `Section size="md"` headings in the Data tabs; each says its difference in one line: Sign-in accounts "Every login, whatever its role (N accounts): create one, change its role, block or delete it. Administrators lists only the logins that may open the admin area." (`UsersManager.tsx`); Administrators "Only the logins that may open the admin area, money and other accounts included: promote, revoke or create one. Every login, whatever its role, is under Sign-in accounts." (`DataTab.tsx`). The repeated "An administrator can open every part of the app..." line inside `AdminUsersManager.tsx` is now only the count |
| m11 Activity omits the year | done (part) | `ActivityTab.tsx` `When`: "D MMM, HH:mm" this year, "D MMM YYYY, HH:mm" otherwise. The five date helpers are not merged: that needs one helper in `src/lib/date` (read-only), see Needs the lead |
| Consistency: Approvals inbox to `ConfirmDestructiveDialog` | not done | `src/components/admin/approvals/*` is not in this package |
| Visual 5: "when was the last backup?" | not done | Needs a new read of `audit_log` (not named in the brief) |

Strings added (staff, English only): "Imported with problems", "Import of {file}: N tables were written, M were not.", "{table}: not written, the server said \"...\"", "The tables that were written stay written. Fix the file for the tables above and import them again.", "Import of {file} failed: no table was written", "Preparing the file...", "Checking the file...".

See the Writes note in `ADM-TEACHING.md` Round 3 (one note for the whole branch, from `git diff d6a3f30e -- src`).

### Owner decisions
- The Administrators line no longer says "each administrator signs in with their own login, so every change is recorded under a name" (it repeated the page; the rule is unchanged). Say if it should come back.

### Needs the lead (fixtures to see the new states)
- Data > Export and import, real run, `admin-data-import` answering 200 with
  - partial: `{ "ok": true, "results": { "families": { "imported": 3 }, "students": { "error": "duplicate key value violates unique constraint \"students_pkey\"" }, "enrollments": { "skipped": "not_importable", "rows": 4, "reason": "Not imported: these rows decide bills and pay. Enter them from their own screens." } } }` -> warn panel naming students;
  - none: `{ "ok": true, "results": { "students": { "error": "permission denied for table students" } } }` -> ErrorState;
  - all: `{ "ok": true, "results": { "families": { "imported": 3 }, "students": { "imported": 12 } } }`.
  Choose a file `{ "tables": { "families": [{ "id": "f1" }], "students": [{ "id": "s1" }] } }` with Dry run off and confirm.
- Dry run with an unreadable file: Dry run on, a file `aurelia-bad.json` holding the text `hello` -> the same ErrorState as a real run, and the fake must record no call.
- m11: one `houseDate()` in `src/lib/date` (read-only for me), then `ReceptionTab.tsx:81`, `AttendanceRepairTool.tsx` `dayLabel`, `levelDefenseLabels.tsx` `dayLabel`, `AdminUsersManager.tsx` `shortDate` and the gallery can use it.
- Capture Data (each tab), Sign-in accounts and Account at 375 px.
