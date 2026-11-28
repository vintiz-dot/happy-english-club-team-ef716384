Where I am / next step: Round 3 (aurelia/adm-sys-r3, base d6a3f30e) committed, see "Round 3" at the end; written, not run. Next: the lead type-checks and renders the states listed under Round 3 > Needs the lead. Earlier: Round 2 (aurelia/adm-sys-ops-r2) committed, see "Round 2" at the end; written, not run. Round 1 note follows. Every file in the package is restyled and committed on aurelia/ops; nothing has been run (only a syntax parse of each file). Next: the lead type-checks and looks at /admin?tab=reception, /feedback at 375 px, /admin/enrollment-requests, Data > Student and parent logins and Demo access, Automation (five tabs), Stars Sync, and the class wallet on the student home.

# OPS status (written, not run)

## Screens, tabs and dialogs

| Screen | What was wrong | What I changed | 4 states | Phone form | Left |
|---|---|---|---|---|---|
| Reception tab (`tabs/ReceptionTab.tsx`, `/admin?tab=reception`) | Legacy cards, `text-2xl` title, red count badge on the tab, four native `confirm()` calls, error card with a hint only | `Page` + `PageHeader` + `UnderlineTabs` (On the screen / Feedback / The screen and its link); Sections "What is on the screen now", "Albums and videos", "Feedback from visitors", "Reception TV power", "The screen and its link"; unread feedback is a neutral count in the tab, not a red dot; rows are `RowItem`s with worded Hide / Show, Edit, Delete; delete item, delete feedback, turn TV off and new display token are `ConfirmDestructiveDialog`s (the token one says the TV disconnects until the app is reinstalled); status badges are `StatusBadge` + word; token and TV buttons are worded, not icon-only | yes / yes (per list) / yes (`ErrorState` + Retry; the "tables not installed" hint kept) / yes | yes (`RowItem`; settings grid stacks) | - |
| Reception item dialog and uploads | Silent upload progress, failures only in a toast | Picture upload: "Shrinking and uploading...", "Picture saved. It shows once you save this item.", failure line with Try again; album: "Shrinking and uploading 2 of 5", saved count, list of files that failed with Try again; video: "Uploading 40%", "Video saved", failure line with Try again; Save reads "Saving..."; album arrows and remove have aria-labels naming the picture | n/a | n/a | yes | The code cannot tell "shrinking" from "uploading" apart (one call), so they share a line |
| Public feedback (`pages/ReceptionFeedback.tsx`, `/feedback`) | Already Ivory; labels not tied to fields, stars not pressed-state, one error line | English with Vietnamese beneath each label (local pattern, no helper needed); labels linked with `htmlFor`; stars and relation chips have `aria-pressed`; 48 px fields; consent as a bordered checkbox row, worded plainly (what happens if left empty); one primary button: "Send" / "Sending..." / "Try again" (with Vietnamese); thank-you only after the insert answered (`role="status"`); failure keeps everything typed and says so | n/a (a form) / n/a / yes (inline, `role="alert"`) / yes | yes | - |
| Enrolment requests (`EnrollmentRequestsManager.tsx`, mounted on `/admin/enrollment-requests`) | A failed read showed nothing; empty returned `null`; emoji in the toast; icon-only decline | Queue as `Table` (Child, Class, Asked on, Message, decision) on `sm` and up, `RowList` below; "Approve and enrol" and "Decline" as verb buttons, the row's own button shows "Approving..."; Decline asks first (`ConfirmDestructiveDialog`); `SkeletonRows`, `EmptyState` "No request is waiting", `ErrorState` + Retry | yes / yes / yes / yes | yes | The page heading around it is in `App.tsx` (see Needs the lead) |
| Student access and recovery (`access/StudentAccessManager.tsx`, Data > Student and parent logins) | Card, lower-case badges, no warning before a re-issue | `Section`; "Has an account / No account yet" as `StatusBadge`; when a card is already outstanding, issuing asks first and says the old code stops working; the one-time code and login are tabular, `select-all`, never wrapped or truncated, shown inline with `role="status"`; copy button reads "Copy login and code"; print path (`tryMakeDocument("access-card")`, fallback) untouched | yes (checking, no match, toasts) / yes / toasts (as before) / yes | yes | `AccessCardDocument.tsx` untouched (print layout) |
| Demo access (`DemoAccessManager.tsx`, Data > Demo access) | Spinner, a failed read looked like "Disabled" | `Section`; status as `StatusBadge` only when the read succeeded; `ErrorState` + Retry otherwise; email and password date in a `dl`; "Switch off demo" asks first and says visitors cannot sign in until a new password is set | yes / n/a / yes / yes | yes | - |
| Stars Sync (`tabs/StarsSyncTab.tsx`) | Legacy hero, a load failure as a bare card | `Page` + `PageHeader` (says every link is made by an administrator); `ErrorState` + Retry for the load failure; the "Tools" tab is now "Link children"; skeleton while loading. Its four existing sections, counts, confirm dialogs and the manual link / settle flows are untouched | yes / yes / yes / yes | as before | `stars/StarsRecordsCenter.tsx`, `stars/StarsTools.tsx`, `stars/useStarsData.ts` NOT restyled: 2,000 lines, already on hec tokens with per-query states, and a mistake there could reach the link tool; recommended as its own follow-up |
| Automation (`tabs/AutomationTab.tsx`) | `PageHero`, three tabs mixing scheduling and money tools, the Approvals, Bulk dates and Gamification headings repeated inside a collapsible titled the same | `Page` + `PageHeader`; `UnderlineTabs` Schedule / Tuition / Attendance / Approvals / Points (local state, as before); one plain sentence per group and per tool on what it changes; the ADM-SYSTEM components that carry their own heading (`BulkEnrollmentDateSetter`, `ApprovalSettingsCard`, `ApprovalInbox`, `PendingApprovalBadge`, `XPSettingsManager`) are mounted without a second heading around them; the others stay in their collapsibles | n/a (each tool owns its states) | yes | No last-run state: see Needs backend |
| Attendance repair (`AttendanceRepairTool.tsx`) | One button that toggled between "Preview" and "Repair Attendance"; a bulleted list; proof refusals only in a toast | "Run the dry run" first; result as a table (lesson date, mark that would be written) / `RowList` on a phone, or "Nothing to repair"; the apply button states the number ("Write 7 marks") and opens a confirm with child, class, range, status and the same number; changing any input drops the dry run (so apply always matches what was listed); an attendance-proof refusal is shown in words ("Refused: the register shows this child was in the room ... remove the mistaken points award first") besides the toast; money-guard dialog untouched | n/a / yes / yes (inline alert) / yes | yes | - |
| Class wallet (`student/StudentWallet.tsx`) | Framer-motion slide on mount, a failed read showed 0, "Cash on Hand" next to "Points" with no unit | Plain section with the page-arrival class only; `dl` of Points (points) and Cash on hand (cash units), tabular; "Class play money. Not tuition." line; skeleton, `ErrorState` + Retry for the cash read; "waiting for your teacher" count as `StatusBadge`; why Withdraw is off is written | yes / n/a / yes / yes | yes | - |
| Withdraw / Deposit dialogs | Emoji-less already; "Request" buttons; conversion shown as icon blocks | Labels above fields (already), units written ("cash units", "points"), a `dl` of what you give and what you get instead of icon blocks, a sentence that nothing changes until the teacher approves; buttons "Send withdrawal request" / "Send deposit request" with "Sending..."; the success toast says the balance has not changed yet; Deposit shows "Checking how much cash you can deposit..." while its read runs (it used to show "no cash" first) | yes (deposit read) / yes / toasts (as before) / yes | yes | - |
| History (`student/StudentLedger.tsx`) | Card list, emoji for cash, `Loading`, no retry | `Table` (When, What, Points, Cash units, Status) on `sm`, `RowList` below; signed figures with the unit written, no emoji; status as `StatusBadge` + word (pending reads "Waiting for your teacher"); `SkeletonRows`, `EmptyState`, `ErrorState` + Retry | yes / yes / yes / yes | yes | - |
| Economy actions (`shared/EconomyActions.tsx`) | Icon-only approve / reject in red / green | Approve and Reject as worded buttons (reject is neutral, not red); "asks to withdraw N cash units"; Log a spend: neutral icon, label above the amount, button "Deduct N cash units". The non-Ivory branch keeps its old classes | n/a | yes | - |
| Class economy settings (`teacher/ClassEconomySettings.tsx`) | Card, spinner, a failed read as nothing | `Section`, `SkeletonRows`, `ErrorState` + Retry, "points = 1 cash unit", the slide-in animation removed | yes / n/a / yes / yes | yes | - |

## Writes untouched

`git diff b881ee85 -- <file>` was run for every file below and read: every removed line that contains a write, a function call or a figure is display text only, except the display-token confirm, where the same `save.mutate({ display_token: newToken() })` moved from a `confirm()` branch into `ConfirmDestructiveDialog`'s `onConfirm`. Line numbers are in the final files.

- `tabs/ReceptionTab.tsx`: `reception_items` update (toggle) 206, delete 214, save update / insert 346-347; `uploadPhotoForTv` 311 and 452, `uploadForTv` 538; `reception-drive-import` 554; feedback approve update 665, delete 674; `tv_command` update 765; settings update 847; token via `newToken()` 914 (inside the confirm). `useQuery` read (lines 92-110 before, same text) unchanged except that `refetch` and `isFetching` are also read. Native `confirm()` calls removed (four); each now opens a `ConfirmDestructiveDialog` whose `onConfirm` runs the same `.mutate` call: delete item 289, delete feedback 732, TV off 821, new token 914.
- `pages/ReceptionFeedback.tsx`: insert 41 with the same payload keys (`name, relation, rating, message, contact, may_show`), `slice(0, 1000)`, no `.select()`. Added only `sendFailed` state around it.
- `access/StudentAccessManager.tsx`: `manage-student-access` calls 96 (search), 116 (status), 130 (issue); `tryMakeDocument("access-card", ...)` payload and `claimUrl` untouched. Issue is now behind a confirm only when a code is outstanding; the confirm's `onConfirm` is the same `issue()`.
- `admin/EnrollmentRequestsManager.tsx`: `markResolved` update 47, the "approved only after the child is enrolled" order (76, 91, 104), `money.run` 94, mutate calls 141 and 226 (decline now through a confirm, same arguments). The query adds `if (error) throw error;` after the same select (see Defect fixes).
- `admin/DemoAccessManager.tsx`: `manage-demo-student` 26, set_password 51, disable 61 (disable now through a confirm).
- `admin/AttendanceRepairTool.tsx`: `repair-attendance` invoke 99 with the same body (`studentId, classId, startDate, endDate, defaultStatus, preview`); `guard.open(...)` untouched; the dry run is `callRepair(true)` 294 and 304; apply is `callRepair(false)` 320 (inside the confirm). `handlePreview` 141 is now unused and left.
- `student/WithdrawModal.tsx`: `economy_transactions` insert 36, `notifications` insert 80, `maxCash`, `pointsCost`, `isValid`, the clamp in the input handler: unchanged.
- `student/DepositModal.tsx`: three `economy_transactions` reads for `maxDepositable`, insert 74, `notifications` insert 115, `pointsGain`: unchanged.
- `shared/EconomyActions.tsx`: `economy_process` rpc 38 with `{ p_tx, p_status }`; the approve / reject `.mutate` calls 72, 81 (Ivory) and 94, 103 (old branch); `economy_transactions` insert 140; `cash_on_hand = Math.max(0, cashOnHand - amount)` update 156: unchanged (the read-modify-write the inventory flags is left as it is).
- `teacher/ClassEconomySettings.tsx`: `classes` update 45 (`economy_mode`, `points_to_cash_rate`): unchanged.
- `student/StudentWallet.tsx`, `StudentLedger.tsx`: reads only (see Defect fixes for the two that now throw on error).
- `tabs/StarsSyncTab.tsx`, `tabs/AutomationTab.tsx`: no write, function call or decision handler changed. Stars Sync's `runNow`, `saveConnection`, `resolve`, link / unlink mutations and its four confirm dialogs, `localStorage` key `hec.stars.section.v1` and the section values (`records`, `tools`, `settle`, `setup`) are as they were.

## Defect fixes made

- `EnrollmentRequestsManager.tsx` query: before, a failed read returned `[]` and the list drew nothing (the component also returned `null` when empty); after, the error is thrown, `ErrorState` + Retry shows, and an empty list says "No request is waiting". Filters (`status = pending`, order) unchanged.
- `StudentWallet.tsx` cash query: before, a failed read counted as 0 cash; after, it is thrown and the card says it could not load. Filters unchanged.
- `DemoAccessManager.tsx`: before, a failed status read showed "Disabled"; after, nothing is shown as enabled or disabled and an `ErrorState` says the state is unknown.
- `AttendanceRepairTool.tsx`: before, changing the student or dates after a dry run left the old result on screen and the same button then applied the NEW inputs; after, any input change drops the dry run, so apply always matches what was listed. No dry run is skipped.
- `DepositModal.tsx`: before, "you don't have any cash" flashed while the limit was still loading; after, "Checking..." shows first.

## Strings added (English / Vietnamese draft)

The staff screens are English only today. The public feedback form carries its own Vietnamese (written in the file). No `src/lib/copy/` file was appended. For the child wallet (English only today) drafts, if wanted: "My bank" / "Ngân hàng của em", "Class play money. Not tuition." / "Tiền chơi trong lớp. Không phải học phí.", "Cash units" / "Đơn vị tiền", "Waiting for your teacher" / "Đang chờ cô giáo duyệt", "Send withdrawal request" / "Gửi yêu cầu rút", "Send deposit request" / "Gửi yêu cầu gửi lại".

## Needs the lead

- `src/App.tsx` lines 98-118 (the `EnrollmentRequestsPage` wrapper, not mine): it draws its own `h1` and the sentence "When no request is waiting, nothing is listed below", which is now untrue (the manager shows "No request is waiting"). Suggested: use `Page` + `PageHeader title="Enrolment requests"` there and drop the last sentence.
- Typecheck: I ran no `tsc`. Please check especially `UnderlineTabsContent` with `className` (Reception, Automation), `Section action` with `undefined` (DemoAccessManager), `SkeletonCard label` (wallet), `RowItem fields` arrays with conditional spreads (ledger, enrolment requests).
- `ConfirmDestructiveDialog` closes itself right after `onConfirm` returns, and the Reception / enrolment / demo callers fire a `.mutate` (not awaited), so the dialog closes before the server answers and the result arrives as the existing toast. Awaiting would need `mutateAsync` (a different call); left as is.
- Check by eye: Reception > The screen, token confirm wording; Reception > On the screen at 375 px (row actions wrap); `/feedback` at 375 px, send with the network off (the "Try again" state keeps the text); `/admin/enrollment-requests` with one pending request (Approve opens the money dialog for a billed month as before); Automation > Tuition (the Bulk Enrolment Dates section sits without a collapsible); student home with economy mode on (wallet, History table in the dialog at 375 px).

## Needs backend

- Automation: last-run state per tool (when it last ran, who, result). The tools show their own result when run; nothing stores a run history, so this page says "This page keeps no run history" instead of showing a state it cannot know.
- Wallet / deposit / withdraw: "the resulting balance only after the server answered" cannot be shown, because a request does not change any balance until a teacher approves it (`economy_process`). The dialog and toast say so. A balance after approval would come from the teacher's approval, not from the child's request.
- Economy `cash_on_hand` read-modify-write in `LogSpendButton` (inventory item 19) is race-prone; it should become one rpc. Not built, and the write is unchanged.
- Reception upload states: the browser shrinks and uploads in one call (`uploadPhotoForTv`), so a separate "shrinking" and "uploading" phase would need that helper to report progress.

## Files deleted

- None.


# Round 2 (aurelia/adm-sys-ops-r2, base 59204c4f; written, not run)

Where I am / next step: round 2 committed; the lead looks at Reception (On the screen with items without pictures), /feedback at 375 px with the keyboard open, Automation > Schedule and > Tuition, Attendance repair, Demo access with its status read failing, Stars Sync.

## Review items (R1-ADMIN-SYSTEM-OPS)

| Item | Status | What changed |
|---|---|---|
| Minor 8, repair confirm overclaim | done | `AttendanceRepairTool.tsx` confirm: "The dry run listed N; the server checks again when you confirm, so if the register changed since, it writes what is missing then." Choosing another child also clears the class. |
| Minor 9, enrolment requests page header | not mine | The header is `App.tsx` (shell): see "Needs the lead". |
| Minor 11, reception thumbnail and buttons | done | `ReceptionTab.tsx`: an icon per kind (`KIND_ICON`) in the 64 px box, no word; a success figure's number moved into the line under the title; Delete is `destructive-quiet` on items and feedback; "Front desk" eyebrow on every header of the page (matches its menu group); dates in the house short form. |
| Minor 12, feedback "Send another" | done | `ReceptionFeedback.tsx` resets name, contact, consent tick, relation, error and retry state as well. |
| Minor 13, demo form hidden on failed read | done | `DemoAccessManager.tsx`: the error shows above the password form, which stays usable (it says a new password enables the demo). The suggestion comment and the help line no longer claim "unguessable" (8 x 8 x 9000 = 576,000 combinations: easy to type, not strong). |
| Minor 18, serif card inside a sans card | done (my side) | `AutomationTab.tsx`: `ScheduleStatusCard` is no longer inside the "Schedule generation" collapsible; it sits beside the tools in its own bordered block. `ScheduleStatusCard.tsx` itself belongs to the other agent and was not touched. |
| Minor 19, dead code | done | `handlePreview` removed (grep: no other use). |
| Interface 2 self-review | done | Feedback form at 375: the Send button sticks to the bottom of the visible area (above the keyboard) with a hairline, static from `sm`; the phone-never-shown line has its Vietnamese on its own line. Access card: the one-time code shrinks to h2 on a phone and scrolls rather than overflowing (`overflow-x-auto`, never cut). Enrolment requests read child, class, asked-on date and two verb buttons; the requester is not in the query and no read was added. |
| Interface 3 self-review | done | Automation: every tool's line says what it changes and when it runs; "Ledger balance inspector" no longer says only "inspect": it can reverse a payment (with reason and confirmation), and says so. Nothing claims a last run (Stars Sync's "Last run" comes from its cursor row). Attendance repair: dates in house form, a failed child list is an `ErrorState` with Retry instead of an empty picker. Stars Sync: eyebrow "System" (its menu group), header says it applies Pixel Pal's records when Run now is pressed or every five minutes while the schedule is on. Its inner tabs and the `stars/*` files are untouched. |

## Calls untouched

`git diff 59204c4f -- <file>` read for ReceptionTab, ReceptionFeedback, StudentAccessManager, DemoAccessManager, AutomationTab, AttendanceRepairTool, StarsSyncTab: no write, function call, argument, display-token or access-code call changed. The feedback insert payload is as it was; the new resets are local state. `callRepair(true/false)` and the `repair-attendance` body are unchanged; the only removed call line is the unused `handlePreview`.

## Needs the lead

- `src/App.tsx` `EnrollmentRequestsPage` (R1 Minor 9): use `Page` + `PageHeader eyebrow="People" title="Enrolment requests"` and drop "When no request is waiting, nothing is listed below".

## Round 3 (ADM-SYS-R3, branch `aurelia/adm-sys-r3` from `d6a3f30e`; written, not run)

Against `docs/project-aurelia/reviews/R2-ADMIN-SYSTEM-OPS.md`, interfaces 2 (Reception, feedback, requests, cards) and 3 (Automation, repair, Stars Sync).

| Finding | State | Where |
|---|---|---|
| M3 `schedule-sessions` offered twice on Automation > Schedule, once as "safe" | done | `AutomationTab.tsx`: the "Schedule generation" collapsible and its "Safe to run again" sentence are gone; the tab offers the function once, through "Sync lessons..." (`ScheduleStatusCard`, its confirmation unchanged), with one line under it: "This runs for the current month. To sync another month, use "Sync lessons for a month" on the Schedule page." (link to `/schedule`). The older generator stays on the Schedule page and now says the same truth (`SessionGenerator.tsx`: description of create / change teacher / delete, then payroll; the sync card's confirmation sentence word for word in a `ConfirmDestructiveDialog`, safe button "Keep the schedule as it is" focused) |
| M4 generator report cannot show its counts | done | `SessionGenerator.tsx` `countOf` (number or list), used by the toast ("Created N · teacher changed N · removed N") and by a Stat row like the sync card's ("Lessons created", "Teacher changed", "Lessons removed", "Skipped: teacher busy"); the payroll note when calculate-payroll did not answer ok, as on the card |
| M5 real enrolment-requests page has no heading | done | New `src/pages/EnrollmentRequests.tsx` (Layout + `Page` + `PageHeader` eyebrow "People", "Enrolment requests", "Classes families have asked to join. Approving enrols the child in that class from today; declining closes the request without enrolling."); `App.tsx`'s wrapper now only lazy-loads it (nothing else in App.tsx changed); the manager's count line no longer repeats the approval sentence. "Nothing is listed below" is gone. `preview/visual-ux/EnrollmentRequestsPage.tsx` now re-exports the real page (`export { default } from "@/pages/EnrollmentRequests"`); `preview/visual-ux/main.tsx` is untouched |
| R1 #9 requests header | done | as M5 |
| m2 reception item title squeezed by its badge at 375 | done | `ReceptionTab.tsx`: the state badge is under the title below `sm` (in the description), beside it from `sm` |
| Reception third tab cut at 375 | done | label "The screen" (was "The screen and its link") |
| m10 Vietnamese on the feedback form not marked | done | `ReceptionFeedback.tsx`: `lang="vi"` on all 13 Vietnamese lines and spans |
| Repair tool ErrorState without `retrying` | done | `AttendanceRepairTool.tsx`: the failure stays while the retry runs; the button says it is trying |
| Sync card's heavy "Not run from this page yet" EmptyState | done | `ScheduleStatusCard.tsx`: a plain line |
| m1 Section heading squeezed beside its action at 375 | not done | `src/components/aurelia/Section.tsx` is the lead's (see Needs the lead) |
| Consistency: one report component for the one function | partly | the two reports now use the same Stat row, labels and payroll note, but they are two copies (`ScheduleStatusCard`, `SessionGenerator`) |
| Stars Sync inner sections onto Surface / StatusBadge | not done | `src/components/admin/stars/*` is not in this round's files |

See the Writes note in `ADM-TEACHING.md` Round 3 (one note for the whole branch).

### Owner decisions
- Automation > Schedule now syncs only the current month (the function's own default when no month is sent, unchanged); another month is synced from the Schedule page. Say if Automation should get a month picker too (that would send a `month` the card does not send today).

### Needs the lead
- `Section.tsx` (m1): give the text block `basis-full sm:basis-auto` so an action drops under the heading on a phone.
- `SessionGeneratorConfirm.tsx` is now imported by nothing (Grep of `src`, `preview`, `scripts` for `SessionGeneratorConfirm` finds only its own file). Not deleted: not my file.
- Fixtures: Schedule page as admin, `schedule-sessions` answering `{ "success": true, "month": "2026-11", "normalized": 0, "created": 3, "updated": 1, "removed": 2, "createdSessions": [], "updatedSessions": [], "removedSessions": [], "skippedConflicts": [{ "class": "Jupiter", "date": "2026-11-30", "time": "17:30", "reason": "Teacher busy" }], "attention": { "noTeacherExpected": [], "noTeacherExisting": [] }, "perTeacher": [], "refresh": { "payroll": "ok" } }` -> toast and Stat row 3 / 1 / 2 / 1; with `"refresh": { "payroll": "calculate-payroll answered 500" }` -> the payroll note. Open "Sync lessons for a month", press "Sync November 2026's lessons..." to see the confirmation.
- `/admin/enrollment-requests` in the preview now shows the real heading; capture it at 375 and 1280, with requests and with none.
- Capture Reception (each tab) and the feedback form at 375; Automation Schedule / Tuition / Attendance tabs and the repair result at 375.
