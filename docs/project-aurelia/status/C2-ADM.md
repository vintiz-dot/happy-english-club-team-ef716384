Where I am / next step: every Major (H1, H2, H3, P1, C1, S1, R1, R2), QA-ENGINEERING-2 Minor 7 and the R5 Minors in my files are written and committed on `aurelia/c2-adm` (rebased on origin/main at the time, so the lead's "Do it alone" token change in ApprovalInbox is kept). Code review (medium) run and its nine findings handled. Suites run here: admin-balances 60/60, navigation-reachability 113/113, breadcrumbs 27/27, approvals-lib 50/50. Nothing type-checked or rendered (shared PC). Next: the lead registers nothing new (the new screens sit in already-registered files), type-checks, renders the recipe below at 390 and 1280 px with reduced motion, and decides the H1 SQL with the owner.

# C2 ADM: the administrator portal, corrective round 2

Brief: `aurelia-cont-reviews/R5-ADMIN.md` (Majors and Minors), QA-ENGINEERING-2 Minor 7. Presentation and flow only: no rpc, write, calculation, permission or route added or changed, no migration file. Money is shown exactly as the server returns it, through `Money`.

## What changed, finding by finding

| Finding | Change | Files |
|---|---|---|
| **H1** lead row says "Unpaid in N past months, the oldest <month>" (the function counts months that CLOSED unpaid, not months still unpaid) | The words are gone from every screen (`unpaidWords` removed). A balance says only what the server reliably returns: the amount, "owed from bills before November 2026", ", for the family", "Owing: <names>". The lead's badge is "Balance to check", not "Unpaid" (a payment recorded on this month's bill is not counted by the function, see Needs backend). `months_unpaid` / `oldest_unpaid_month` stay in the mapping, never shown. The definition says exactly what is counted, and that this month's bills and payments are not. SQL proposed below. | `src/lib/adminBalances.ts`, `AdminAlerts.tsx`, `home/LeadException.tsx`, `scripts/pgtest/admin-balances.test.mjs` |
| **H2** "Open the family" opens a page with no money | The family page has a "Balance" section first under the header, from the SAME read (`useBalancesToCheck`, the home's query key): the amount through `Money`, the month, "Owing: <names>", "Open <child>'s bills" per owing child (`/students/<id>?tab=tuition`, carrying "Back to <family>"), the definition and "As read at HH:MM". States: loading skeleton; failed = ErrorState with Try again ("This is not 'nothing owed'"); no row = "No balance to check: after every payment recorded on bills before <month>, this family owes nothing from them"; no row in a cut answer / beside unreadable rows = says the list may be incomplete, each reason apart. Children matched to `child_names` by exact full name (`owingMembers`); when none match, "Each child's bills" for the active children (never called owing). | `src/pages/FamilyDetail.tsx`, `adminBalances.ts` (`familyBalanceOf`, `owingMembers`) |
| **H3** a just-paid family stays at the top for 5 min | Balances and the four queue counts: `staleTime` 30 s, `refetchOnMount: "always"`, `refetchOnWindowFocus: true` (`FRESH_ON_RETURN`); ungraded/attendance 2 min + focus. While a fresh read runs over the shown answer: "As read at 10:42. Checking again…" (polite status) under the Money caption and on Start here (time from `dataUpdatedAt`, Hanoi, 24 h). Approving/declining an enrolment request invalidates `["admin-alerts-queues"]` and Reception's `["reception","enrolment-waiting"]`. The family page reads the same key when it is 30 s old (not on every mount: the review's cost note). | `AdminAlerts.tsx`, `home/LeadException.tsx`, `EnrollmentRequestsManager.tsx`, `FamilyDetail.tsx` |
| **P1** long names squeezed beside the header buttons | `PageHeader` gets one optional prop, `actionsPlacement?: "beside" \| "below"` (default "beside": every other caller unchanged, same classes). "below": the actions get their own row under the meta, left-aligned, full width each on a phone. Used by `ProfileHeader` (student, teacher, family) and `ClassDetail`. The AI report trigger sits in its own inline wrapper, so a box passes the phone's full width to its button. | `aurelia/PageHeader.tsx`, `profile/ProfileHeader.tsx`, `pages/ClassDetail.tsx`, `pages/StudentDetail.tsx` |
| **C1** class lesson list hidden until 30 % scrolled into view | `DataReveal` removed: the list is on screen as soon as it is read. | `class/ClassCalendarEnhanced.tsx` |
| **S1** Schedule's first screen holds no lesson | The six-item key is folded behind one button on the count line, "Key: what the colours and icons mean" (closed by default, `aria-expanded`, the kit's `Disclosure`, choice remembered per viewer in localStorage `hec.calendar.key-open`, guarded). "Sync lessons for a month" moved under the calendar (all widths). Together they take about 140 px (1280) / 230 px (390) off the top. Same fold on every page that embeds `GlobalCalendar` (teacher pages). | `calendar/PremiumCalendar.tsx` (`legend` prop), `schedule/GlobalCalendar.tsx`, `pages/Schedule.tsx` |
| **R1** "Open access cards" opens Export and import, names a tab that does not exist | Data's tab is in the address (`?sub=`, replace, the first tab left out, an unknown value dropped; `/admin?tab=data` opens as before). The link is `/admin?tab=data&sub=users` (Sign-in accounts, whose first tool is "Student access and recovery"); the sentence says "Opens Data > Sign-in accounts, Student access and recovery". | `tabs/DataTab.tsx`, `tabs/ReceptionTab.tsx` |
| **R2** "Screen last checked in 11/30/2026, 10:00:00 AM ago" | One local helper `whenOf` (Hanoi via `dayjs.tz`, 24 h, D MMM): chip "Screen on now" / "Screen last checked in 25 min ago" / "... at 10:00 today" / "... yesterday at 18:42" / "... on 29 Nov at 18:42" (year added for another year). The same for feedback times ("Today, 10:00", "29 Nov, 18:42"), "Reception computer last seen ..." and the TV command's time. No `toLocaleString` left on the page. | `tabs/ReceptionTab.tsx` |
| **QA Minor 7** children's names in `?q=` and `?from=` | The directory SEARCH is never written to the address: it lives in this tab's memory of the list (sessionStorage `hec.directory.<students\|teachers\|families>`: filters query + search) and in the history state of the link that goes back. It returns on Back / Forward / reload (POP), from a link that hands it over (`directorySearch` state: the profile's "Back to students (filtered)", the family decision "Find it in Families"), and from an old `?q=` (read once, then removed with replace). A fresh visit, or the menu's plain link to the open list, starts empty. Profile links are the plain `/students/<id>`; an old `?from=` is read once, remembered, and removed from the address. Filters (ids, switches, sort) stay in the address. | `people/useDirectoryParams.ts`, `profile/returnPath.ts`, `profile/useProfileReturn.ts` (new), `pages/Students.tsx`, `StudentsList.tsx`, `TeachersList.tsx`, `FamiliesList.tsx`, `profile/profileDecisions.ts` |

### Minors (by user harm)
- One return rule for the three profiles and the class page (R5 Minor): history-state `returnTo` first (Home's Start here and list rows pass "Back to Home"; the family page's child rows and bill links pass "Back to <family>"), then an old `?from=`, then the directory as left in this tab ONLY when it was left for this very profile (`leftFor`), then the plain list. `useTabParam` now keeps the history state on a tab change, so the way back survives tab changes and a reload.
- The figure "1" on single-record rows is gone (list and lead); they still count 1 in the group and header totals. The list rows have no "Unpaid" badge.
- Lone words: the month and ", for the family" never break (`whitespace-nowrap`), `text-pretty` on the money line.
- The balance definition is one line ("Bills before November 2026, after every payment and a sibling's credit.") with "How this is worked out" (Disclosure) holding the full rule.
- Start here waits only for a read that could outrank it (`lead.state === "pending"`), not for the slowest read.
- Home date "Monday 30 November" (was "MONDAY, NOVEMBER 30").
- Phone: "Needs a decision" comes before the facts on profiles (flex order, from sm after them as before).
- Phone: "Reset filters" sits beside "Filters" on Students.
- Family page: sibling holds use the Hanoi month; a failed read (other than the column not installed) says "Sibling-discount holds could not be loaded" under the children.
- Class page figures centred on one line; "Lessons this month" counts lessons not cancelled and not holiday, "(not counting N cancelled or holiday)"; the month name on its own line under the arrows on a phone.
- Back links: the profiles' `BackLink` on the class page and Enrolment changes too; "Back to classes" in sentence case.
- Calendar view change no longer waits for the exit (no `mode="wait"`, no exit).
- Schedule: "· 2 marked" in week/day boxes and month chips (was a bare "2"); a week range's halves never split ("30 Nov –" / "6 Dec").
- Reception "Next at the desk": one filled button (the first row with something waiting).
- Enrolment requests: "Decided by an administrator; the date was not recorded".
- Approvals: waiting requests first; decided ones under "Decided" with "Decided <day> <time> by <name>." as plain text (no name badge); "Done alone, please read".

## Lines near money or a call (all unchanged in behaviour)
- `admin_balances_to_check()` is called exactly as before (`readBalancesToCheck`, no arguments); only the react-query options changed (freshness) and a second reader (FamilyDetail) uses the same key. No new rpc, table, function or write.
- `EnrollmentRequestsManager`: the approve / decline writes and the checked enrol path are untouched; only two `invalidateQueries` added after success.
- `DataTab` / `ReceptionTab`: no read or write changed; Data's tab is now controlled by `?sub=`.
- `ClassCalendarEnhanced`: `calculate-payroll` behind "Show" unchanged; the lesson count is a count of rows already read.
- `FamilyDetail`: the sibling-hold read is the same select; only how its error is reported and the month used to filter it changed.

## Proposed for H1 (owner decides; NOT added as a migration file)
The screen stays as it is now (amount and who) until this is live; after it, a line such as "Not cleared since October 2026 (Hoàng An)" can be shown from `unpaid_since` / `unpaid_since_child`, and "Open the family" can become "Open <child>'s bills" from `owing_student_ids`. File name when added: `supabase/migrations/<UTC ts later than every file on main>_admin_balances_unpaid_since.sql` (main's latest today: `20261130200000`). The return type changes, so it drops and recreates (re-grant included); the old columns are kept, so a client either side of it works.

```sql
-- C2 ADM (R5 Major H1/H2): months still unpaid, not months that closed unpaid; the owing children's ids; the month
-- the server counted before. Admin only. STABLE. Paste into the Supabase SQL editor.
DROP FUNCTION IF EXISTS public.admin_balances_to_check();
CREATE FUNCTION public.admin_balances_to_check()
RETURNS TABLE (
  family_id uuid, student_id uuid, display_name text, child_names text, payable_vnd numeric,
  months_unpaid integer,           -- NOW: past months from unpaid_since to the latest (inclusive), for unpaid_since_child
  oldest_unpaid_month text,        -- NOW: = unpaid_since (kept for clients that read it)
  unpaid_since text,               -- the first past month after the latest one that closed at 0 or in credit (else the first bill)
  unpaid_since_child text,         -- for a family: the child whose unpaid_since it is (the oldest); a child: its own name
  owing_student_ids uuid[],        -- the children whose own balance is above 0, ordered by name
  before_month text                -- the Hanoi month "YYYY-MM" the bills are counted before
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH guard AS (SELECT public.has_role(auth.uid(), 'admin'::app_role) AS ok),
  this_month AS (SELECT to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS m),
  past AS (
    SELECT i.student_id, i.month,
           COALESCE(i.carry_out_debt, 0) - COALESCE(i.carry_out_credit, 0) AS closing,
           row_number() OVER (PARTITION BY i.student_id ORDER BY i.month DESC) AS rn
    FROM public.invoices i, this_month t
    WHERE i.month < t.m
  ),
  latest AS (SELECT student_id, closing FROM past WHERE rn = 1),
  cleared AS (SELECT student_id, max(month) AS last_clear FROM past WHERE closing <= 0 GROUP BY student_id),
  per_child AS (
    SELECT s.id AS student_id, s.family_id, s.full_name, l.closing,
           CASE WHEN l.closing > 0 THEN
             (SELECT min(p.month) FROM past p
               WHERE p.student_id = l.student_id AND (c.last_clear IS NULL OR p.month > c.last_clear))
           END AS since
    FROM latest l
    JOIN public.students s ON s.id = l.student_id
    LEFT JOIN cleared c ON c.student_id = l.student_id
  ),
  per_child_n AS (
    SELECT pc.*, (SELECT count(*)::int FROM past p WHERE p.student_id = pc.student_id AND p.month >= pc.since) AS n
    FROM per_child pc
  ),
  fam AS (
    SELECT p.family_id, NULL::uuid AS student_id, f.name AS display_name,
           string_agg(p.full_name, ', ' ORDER BY p.full_name) FILTER (WHERE p.closing > 0) AS child_names,
           sum(p.closing) AS payable_vnd,
           (array_agg(p.n ORDER BY p.since, p.full_name) FILTER (WHERE p.closing > 0 AND p.since IS NOT NULL))[1] AS months_unpaid,
           min(p.since) FILTER (WHERE p.closing > 0) AS since,
           (array_agg(p.full_name ORDER BY p.since, p.full_name) FILTER (WHERE p.closing > 0 AND p.since IS NOT NULL))[1] AS since_child,
           array_agg(p.student_id ORDER BY p.full_name) FILTER (WHERE p.closing > 0) AS owing_ids
    FROM per_child_n p JOIN public.families f ON f.id = p.family_id
    WHERE p.family_id IS NOT NULL
    GROUP BY p.family_id, f.name
  ),
  solo AS (
    SELECT NULL::uuid AS family_id, p.student_id, p.full_name AS display_name, p.full_name AS child_names,
           p.closing AS payable_vnd, p.n AS months_unpaid, p.since, p.full_name AS since_child,
           ARRAY[p.student_id] AS owing_ids
    FROM per_child_n p WHERE p.family_id IS NULL
  )
  SELECT x.family_id, x.student_id, x.display_name, x.child_names, x.payable_vnd,
         COALESCE(x.months_unpaid, 0), x.since, x.since, x.since_child, x.owing_ids, t.m
  FROM (SELECT * FROM fam UNION ALL SELECT * FROM solo) x, guard g, this_month t
  WHERE g.ok AND x.payable_vnd > 0
  ORDER BY x.payable_vnd DESC;
$$;
REVOKE ALL ON FUNCTION public.admin_balances_to_check() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_balances_to_check() TO authenticated;
```
Cases for `admin-balances.test.mjs` (lead; they need the pgtest harness with this migration): late every month for 12 months, owing one month now -> `unpaid_since` = that month, `months_unpaid` 1 (the closing hits 0 every month before it); paid then late again -> since = the month after the last zero; two children (count and since from the SAME child, the oldest); a family whose credit child nets the debt to 0 -> no row. `unpaid_since` means "the balance has not been cleared since": under oldest-first payment the oldest month still partly unpaid can be later (a part payment that never reached 0); if the owner wants that month instead, it needs a payment-allocation rule, so say "not cleared since", never "unpaid since".

## Needs backend / owner
- **Owner (money truth):** the function counts only bills BEFORE this month and the payments recorded on them. A family that pays an old debt against THIS month's bill (the payment form's month = this month) still shows on the home until the month turns. The definition now says so ("November 2026's bills, and payments recorded on them, are not counted"). A fix is a rule for the function (for example `greatest(0, payable - this month's recorded_payment beyond its own total)`), which only the owner can choose.
- The SQL above (H1/H2).
- `before_month` (above) so the screen names the month the server used, not the device's Hanoi day.

## Needs the lead
1. Type-check. Look at: `PremiumCalendar` (`legend?: React.ReactNode` with the global React namespace, as its `VIEWS` already does); `useDirectoryParams` (`useNavigationType`, `setParams(fn, { replace, state })`); `AdminAlerts` (`useBalancesToCheck(day, { everyMount })` spreads `refetchOnMount: true as const` after `"always" as const`); `FamilyDetail` (`SkeletonText lines label`, `returnState` from `class/returnPath`); `ProfileHeader` (`DecisionAction.state`).
2. `navigation-reachability.test.mjs`: add the access-card link (`/admin?tab=data&sub=users` in `ReceptionTab.tsx`, and that `DataTab.tsx` reads `?sub=`). Its line 250 note about `/schedule?date=` is still stale (C1).
3. `DESIGN_CONTRACT.md` / `AGENTS.md` (QA Minor 7, "pick one rule and write it"): proposed sentence: "No person's name goes into an address. A directory keeps its filters (ids, switches, sort) in the address and its typed search in this tab's sessionStorage and in history state; an old `?q=` / `?from=` is read once and taken out of the address." The grading list's `?q=` (`src/lib/teacherPageContext.ts`, the teacher builder's) still writes a child's name into the address.
4. `aurelia/DataTable.tsx` `RowItem` takes no history state, so the family page's phone child rows open the profile with "Back to students", not "Back to <family>" (the desktop table carries it).
5. Not mine, same owner rule ("no admin section may look empty while its data is ready"): `src/components/admin/voice/{ModelsSection,ReliabilitySection,VerificationSection}.tsx` wrap their data in `DataReveal` (hidden until scrolled into view). `useFinanceSummary` still runs `calculate-payroll` on every home arrival (R5 Minor; a `withPayroll` flag, finance's file).
6. R5 Minors outside my files: `student/StudentOverviewTab.tsx` "In class now" from `currentClassesOf` (the header's rule); `AutomationTab.tsx` `pt-4` under the approvals intro; `UnderlineTabs` edge fade; the shell items (Install bar, sidebar entry into view, crumb rule, two-line top bar on Enrolments, the floating tools button over "Manage" / "Modify enrolment"); `src/lib/date.ts` house helper (ReceptionTab keeps a local `whenOf` until then).
7. Copy for review: no student/family strings added (admin only, English).

## Preview: URLs, clicks, expected (390 and 1280 px, reduced motion, light; then motion on)
Base `http://localhost:8091/?screen=<id>`. All screens are in files already registered in `screens/index.ts`.

1. **Home, H1/H3** `?screen=c1-admin-home` -> Start here: "START HERE · MONEY", "Gia đình Hoàng", badge "Balance to check", "4.200.000 ₫ owed from bills before <this month>, for the family" (month and ", for the family" never alone on a line), "Owing: Nguyễn Hoàng Phương Thảo Nguyên", "As read at HH:MM", button "Open the family". NO "Unpaid in", no "the oldest", no "1" beside any balance. Under MONEY: "Bills before <month>, after every payment and a sibling's credit." + "How this is worked out" (opens the full rule, `aria-expanded` true) + "As read at HH:MM"; rows Trần Minh Quân and Nguyễn family with no figure and no badge. Date eyebrow "MONDAY 30 NOVEMBER" style (day before month).
2. **H3 return** from (1) press "Open the family", then browser Back: the home shows the cached rows with "As read at HH:MM. Checking again…" for a moment, then a new time; the network log shows a new `rpc/admin_balances_to_check` on every return (focus after 30 s also). `?screen=admin-requests` approve a request, then open Home: the enrolment queue count is read again.
3. **H2** from (1) "Open the family" -> `/families/fam-2`: "Back to Home" above the name; "Balance" first under the header: "4.200.000 ₫ owed from bills before <month>, for the family", "Owing: Nguyễn Hoàng Phương Thảo Nguyên", link "Open Nguyễn Hoàng Phương Thảo Nguyên's bills →" -> `/students/stu-nguyen?tab=tuition` with "Back to Gia đình Hoàng". Directly: `?screen=c2-family-balance` (same), `&balances=none` -> "No balance to check: ...", `&balances=failed` -> "The family's balance could not be read" + Try again, `&balances=cut` -> "...that list may be incomplete...", `&balances=odd` -> found (fam-2 is listed).
4. **P1** `?screen=c1-student-long` at 1280: the full name on ONE serif line; the three actions on their own row under "Active · In 1 class now", left-aligned; at 390 the three buttons equally full width (AI Report included). `?screen=c1-teacher-new` and `?screen=c1-class` the same (class name over at most two lines, Archive/Delete under the meta).
5. **QA Minor 7** `?screen=c1-students-filtered` (an old `?q=Thảo&sort=name-desc` link): the box says "Thảo", the address keeps only `sort=name-desc` (no `q`). Open "Nguyễn Hoàng Phương Thảo Nguyên": address `/students/stu-nguyen` (no `from`), "Back to students (filtered)". Change tab (Enrolments), reload: still "(filtered)". Press it: the list with "Thảo" and Z-A, address without `q`. Browser Back to the profile, Back again: the list with "Thảo". Press "Students" in the menu: the box is empty. Then search "Lan" on Students, go Home and open "Trần Minh Quân" (a Money row): the profile says "Back to Home", never "Back to students (filtered)". `?screen=c1-student-long` (old `?from=`): the address drops `from` at once; the link says "(filtered)". `?screen=c1-family-three` -> its decision "Find it in Families" opens `/families` with the family's name in the box and not in the address.
6. **C1** `?screen=c1-class` (normal motion, not reduced): the lesson rows are visible the moment the page settles, before any scroll; "Lessons this month 4 (not counting N cancelled or holiday)" on one centred line with "Staff pay this month Show"; at 390 "November 2026" whole on its own line under the arrows.
7. **S1** `?screen=c1-schedule-week` at 390: no key above the grid; the count line has "Key: what the colours and icons mean"; a lesson box (or the grid's first row) is in the first viewport; "Sync lessons for a month" is under the calendar. Press Key: the six states open in place, button says "Hide the key"; reload: it stays open (localStorage); press again to close. At 1280 x 900: today's first lesson (about 17:30 in this fixture) is visible without scrolling the page. Week boxes say "· 2 marked"; at 390 the week label wraps only at the dash. Switch Week -> Month: the month appears at once (fade in, no wait).
8. **R1** `?screen=c1ops-reception`: Access cards row: "Opens Data > Sign-in accounts, Student access and recovery, to issue or print one."; press "Open access cards" -> `/admin?tab=data&sub=users`, Sign-in accounts selected, "Student access and recovery" first. `?screen=c2-data-access-cards` the same; press "Export and import": `sub` leaves the address; `&sub=bogus` -> Export and import, `sub` dropped.
9. **R2** `?screen=c1ops-reception` chip (default fixture today 10:00): after 12:00 Hanoi "Screen last checked in at 10:00 today" (before 12:00: "... N min ago"); `&seen=now` "Screen on now"; `&seen=recent` "Screen last checked in 25 min ago"; `&seen=yesterday` "... yesterday at 18:00"; `&seen=week` "... on <D MMM> at 18:00"; `&seen=never` "Screen has not checked in yet". Never "ago" after a date, never M/D/YYYY. `&rtab=Feedback`: times "Today, 10:00" / "29 Nov, 10:00". Only one filled button in "Next at the desk".
10. **Approvals** `?screen=c1-admsys-approvals`: waiting requests first; then "Decided" with "Decided <day> <time> by <name>." as plain text; "Done alone, please read". The "Do it alone" confirmation behaves as the lead's change.
11. **Requests** `?screen=c1ops-requests-decided`: the undated row reads "Decided by an administrator; the date was not recorded".
12. **Profiles phone** `?screen=c1-student-decisions` at 390: "Needs a decision (2)" right under the header, before the facts. `?screen=c1-students-filtered` at 390: "Reset filters" beside "Filters (1 on)".
