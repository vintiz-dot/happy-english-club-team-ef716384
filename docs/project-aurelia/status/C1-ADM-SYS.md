Where I am / next step: C1 ADM-SYS committed on `aurelia/c1-adm-sys` (written, not run: shared machine, no tsc/vite). Next: the lead type-checks, registers `C1_ADMSYS_SCREENS` and renders the URLs below.

# C1 ADM-SYS: system tools and admin teaching

## What was open on main, and what I did

Round 3 had already fixed R2's M1 (partial import), M2 (Level Defence failed reads), m3, m4 (discard confirm), m5 (assignments caption), m6, m7, m9 and part of m11 (checked against the code before starting). What remained, by points:

| Finding | State | Where |
|---|---|---|
| Consistency: Approvals inbox decisions had no named confirmation (R2, interface 1) | done | `approvals/ApprovalInbox.tsx`: Reject, "Do it alone" and Withdraw open a `ConfirmDestructiveDialog` (title names the change, the safe button is worded "Keep it waiting" / "Wait for the other administrator" / "Keep my request"). `act` now resolves to the server's refusal text (or null); the dialog's handler throws it, so the dialog STAYS OPEN and says why. Approve and "I have read this" are unchanged (not destructive) |
| Hierarchy: what needs a decision first on Level Defence | done | `tabs/LevelDefenseTab.tsx`: a "Waiting on someone" row of filter buttons with counts (case waiting for a teacher, open to defend, taking the test), shown only when claims and tests were read (never on a failed read), pressing one filters the list, pressing again clears it; the state Select gained "Case waiting for a teacher" |
| m11 one house date helper | not done | `src/lib/date.ts` is not in my files (see Needs the lead) |
| "When was the last backup?" on Data | not done | needs a new `audit_log` read, which is not named in the unit |

Not touched: Account, Admin users, XP, Announcements, Assignments, Gallery, Activity, AI actions: nothing open on main that is presentation-only (each re-read against R2).

## Lines near admin-user / auth / write calls (behaviour unchanged)

- `ApprovalInbox.tsx`: the calls are the same functions with the same arguments: `rejectRequest(row.request_id, cleanReason(note))`, `releaseOwnRequest(row.request_id, look?.token)` (was `look.token`; the release button only renders when `look` exists, so the value is the same), `withdrawRequest(row.request_id)`. They now run from a confirm's `onConfirm` instead of the button. `act` still locks with `inFlight`, still calls `onChanged`, `refetch`, `invalidateQueries`.
- No file in this unit touches `manage-admin-users`, `AdminUsersManager.tsx` or any auth call.
- `LevelDefenseTab.tsx`: read-shaping only (`waitingOn` counts, one more filter value). `rowMutation`, `bulk`, `invokeDefense` untouched.

## Preview URLs (screens in `preview/visual-ux/screens/c1admsys.ts`, registration under Needs the lead)

Each honours `&state=ok|error|empty|loading`.

1. `?screen=c1-admsys-approvals&sub=approvals` - Approvals tab: three requests. Open the first (asked by another admin): "Approve and make the change" and "Reject (write why first)"; type a reason, press Reject: a dialog "Reject "A change to a billed month"?" with "Keep it waiting" focused; confirm: "Rejected: nothing was changed." Open the second (asked by me): "Do it alone" and "Withdraw my request" each open their own dialog.
2. `?screen=c1-admsys-approvals-refused&sub=approvals` - the same, but Reject and Withdraw are refused: the dialog stays open and shows "It did not work." with the server's sentence; "Keep it waiting" still closes it.
3. `?screen=c1-admsys-data-import` - Data > Export and import: choose any small JSON file `{"tables":{"families":[],"students":[],"teachers":[]}}`, untick Dry run, confirm: toast "Imported with problems", a warn panel naming `students` with the server's error, never "Import successful".
4. `?screen=c1-admsys-level-defence` - "Waiting on someone": "1 Case waiting for a teacher", "1 Open to defend", "1 Taking the test". Press the first: the list narrows to that child and the state Select reads "Case waiting for a teacher"; press again: all children. At 390 px the buttons wrap, each 44 px tall.
5. `?screen=c1-admsys-level-claims-failed` - the claims read fails: "could not be loaded" in the switch column, no "Waiting on someone" row, bulk disabled with its sentence.

## Needs the lead

- Register `C1_ADMSYS_SCREENS` (export of `preview/visual-ux/screens/c1admsys.ts`) in `preview/visual-ux/screens/index.ts`, like the other `c1*` files.
- One house date helper in `src/lib/date.ts` (m11): five local helpers still exist (`AdminUsersManager` dayjs `shortDate`, `AttendanceRepairTool` `dayLabel`, `ReceptionTab`, `levelDefenseLabels.dayLabel`, gallery dayjs).
- `useAdminAnnouncements` (`src/hooks/useAnnouncements.ts`) still returns neither `isError` nor `refetch`; `AnnouncementManager` works around it.
- Check by eye: in the approvals fixture, `pressTab` reads `&sub=approvals` (Radix trigger id suffix `-trigger-approvals`).

## Needs backend / owner

- A "last backup" line on Data needs a read of the export rows in `audit_log` (not done here).

## Unfinished

- Nothing was run. No unit suite covers these files (grep of `scripts/pgtest/*.mjs` finds none for approvals or Level Defence UI; `approvals.test.mjs`-type suites test `src/lib/approvals.ts`, which I did not change).
