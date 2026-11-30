# R6-ADMIN: independent review of the administrator portal after corrective round C2

Reviewer: independent (built nothing here, wrote none of R1-R5).
Code: worktree `aurelia-cont` = main at `800907af` (+ docs `5adf2a64`, `16398b7a`). This round read as `git diff 800907af^1 800907af` (the `aurelia/c2-adm` merge: 38 files) plus every admin-visible file changed since R5's `15202f8b` (`git diff --stat 15202f8b 800907af^1`; for admin surfaces only `navSections.ts`, `PWAInstallButton.tsx`, `ApprovalInbox.tsx` and the register sheet `AttendanceDrawer.tsx`, the last owned by C2-TCH). Builder's note `status/C2-ADM.md` was checked against the code and the screenshots, not trusted.
Screenshots: `scratchpad/aurelia-cont-shots/r6/admin/*.png` beside `r5/admin/*.png` (made-up data, reduced motion forced, one viewport tall; 390 px = phone frame). `adm-classes-1280`, `adm-data-import-1280`, `adm-level-defence-1280` and `adm-students-filtered-1280` are byte-identical to R5 (md5). Ran: `node scripts/pgtest/admin-balances.test.mjs` -> 60 passed, 0 failed. Nothing else was built, type-checked, served or queried. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

## 1. Verdict

- Admin home: **85/100 - NEEDS REFINEMENT** (R5 79)
- Directories and profiles (student, teacher, family): **79/100 - NEEDS REFINEMENT** (R5 75)
- Class workspace, Schedule and session dialogs: **77/100 - NEEDS REFINEMENT** (R5 70)
- Reception, enrolment requests, approvals, Level Defence, data tools: **77/100 - NEEDS REFINEMENT** (R5 70)
- Admin navigation: **83/100 - NEEDS REFINEMENT** (R5 83, nothing in it changed)

C2 did real work and most of it holds up: the false "unpaid since" words are gone, the family page now shows the balance with honest states, the home re-reads on every return and says when it read, long names get the full measure, the class lesson list is no longer hidden until scrolled, the access-card link and the TV chip are right, and children's names are out of the address. Of R5's eight Majors, six are fixed and two (H2, S1) are fixed only in part. Neither fix reaches the phone: an admin who presses "Open the family" on a phone lands on a page whose first screen names a different decision, and the Schedule's first screen still shows no lesson at 390 px or today's lessons at 1280 x 900. The C2 status file says the second one works; this round's own screenshot shows it does not. The owner's rule ("no admin section may look empty while its data is ready") is still broken in two places: the student Overview's "In class now" shows an empty state for a child who is in a class, and three Voices sections stay hidden until scrolled into view.

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Start here is clean: no "1", "Balance to check", "Owing:", read time (adm-home-1280 y 360-500). But the one-line definition leaves "credit." alone on a second line with a ~32 px leading jump, because the inline 44 px disclosure button sets that line's height (y 654 / 686; adm-home-390 y 714 / 745). The Install row is still the browser's grey bar (y 808; it glows in adm-home-dark). |
| Information hierarchy | 15 | 5 | 15 | The top verified exception, its record, amount, period, who owes it, when it was read, and one action, first on both widths (adm-home-390 y 260-600). The Money group's definition is one line with the full rule folded. |
| Animation and interaction (code) | 15 | 4 | 12 | Welcome once a Hanoi day. The lead's brass rule draws once (`LeadException.tsx:90-96`, `useFirstArrival`; calm fades, off is still). The definition opens through the kit's `Disclosure` (`motionDur.tab`, inert while shut). Money is never animated, and nothing replays on refetch (the block is keyed by row id). Correct and quiet, not exceptional. |
| Functional completeness | 15 | 4 | 12 | H1: the words are removed, not reworded (`adminBalances.ts`; suite case). H3: `FRESH_ON_RETURN` and "As read at … Checking again…" (`AdminAlerts.tsx:91-95, 126-137`). H2: the family page shows the balance. Remaining: on a phone the destination does not show the exception on its first screen and lists a different decision (Major F1). Payment success paths still do not invalidate the balances key (Minor). |
| Navigation (home links) | 10 | 4 | 8 | Start here and the list carry `HOME_RETURN`, so the family page says "Back to Home". But the way back does not stack: Home -> family -> "Open X's bills" -> back to the family, and the family's link becomes "Back to families" (Minor). The family's phone child rows carry no way back (`RowItem`, carried). |
| Responsive | 8 | 5 | 8 | 390: greeting, sentence, Start here and its full-width action all in the first viewport. Month and ", for the family" never break. No sideways scroll (adm-home-390). |
| Accessibility | 7 | 4 | 5.6 | The disclosure has `aria-expanded`/`aria-controls`. One name per row (`balanceSentence`). But two `role="status"` regions (Start here and the Money list) both announce "Checking again…" on every arrival and focus (Minor). The h1 is still the greeting. |
| Performance (code) | 5 | 4 | 4 | One STABLE rpc and four head counts on every arrival are cheap. The alerts read now refetches on focus every 2 min and pages through the whole month's attendance (`AdminAlerts.tsx:275-278`). `calculate-payroll` still runs on every arrival (carried). |
| Design consistency | 5 | 4 | 4 | The date now reads "Monday 30 November". The lead's emphasis is brass while the profiles' "Needs a decision" is warn: two colours for one idea. |
| **Total** | | | **84.6 = 85** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | P1 fixed: "Nguyễn Hoàng Phương Thảo Nguyên" and "Cô Đỗ Thị Thanh Hương Giang" on one serif line, with actions on their own row aligned with the meta (adm-student-1280 y 243, 354; adm-teacher-1280 y 243, 384). Phone actions all full width (adm-student-390 y 408-520). The family Balance section says "bills before November 2026" three times (code, `FamilyDetail.tsx:113-170`). |
| Information hierarchy | 15 | 4 | 12 | "Needs a decision" now comes before the facts on a phone (adm-student-390 y 576). But the Overview's "In class now" is an empty state for a child the header puts in a class (Major N1). The family's balance is not among its decisions and sits below the phone fold (Major F1). |
| Animation and interaction (code) | 15 | 4 | 12 | `ProfileArrival`/`ArrivalBeat` run once per record per load, calm and off are handled, and nothing hides input. They still use the legacy `dur.reveal` instead of the semantic tokens. |
| Functional completeness | 15 | 4 | 12 | Family Balance: loading, failed with Try again ("not 'nothing owed'"), none, cut list and unreadable rows each worded apart. Children are matched by exact name, with a fallback that never calls a child owing (`FamilyDetail.tsx:94-170`; suite cases). Sibling holds use the Hanoi month and say when the read failed. But "In class now" contradicts the header (N1). |
| Navigation and discoverability | 10 | 4 | 8 | One return rule (`returnPath.ts:214-224`), "Back to students (filtered)" without a name in the address, `useTabParam` keeps state across tabs. The chain does not stack, and the family's phone rows lose the way back (Minors). |
| Responsive | 8 | 4 | 6.4 | "Reset filters" sits beside "Filters" (adm-students-filtered-390 y 433). On a phone the family page's balance, the reason the admin came, is below the first screen (adm-family-390: the facts run to y 820). |
| Accessibility | 7 | 4 | 5.6 | The 44 px BackLink, the decision links and the balance's bill links are 44 px (`STATE_LINK`). `aria-label` on the bills list. Heading order h1 > h2. |
| Performance | 5 | 3 | 3 | Still `manage-admin-users listUsers` (every user) for one e-mail on all three profiles. The family page now reads the whole school's balance answer to show one family (cheap but unbounded up to 1,000 rows). |
| Design consistency | 5 | 4 | 4 | One header and one BackLink for profiles, the class page and Enrolment changes. `BackLink` lives in `admin/profile/ProfileHeader.tsx`, not in `aurelia/` as R5 asked. |
| **Total** | | | **79.0** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The class title is over two lines with the actions under it. Figures sit on one centred line: "Lessons this month 2 (not counting 2 cancelled or holiday)" and "Staff pay this month Show" (adm-class-1280 y 595). The key is folded. New: "· 2 marked" is cut to "· 2 …" in narrow week boxes (adm-schedule-past-1280 x 973-1071, y 647). |
| Information hierarchy | 15 | 3 | 9 | The Schedule still opens on controls and an empty afternoon. At 390 the first screen ends on the empty 13:00 and 14:00 rows. At 1280 x 900, today's 17:30 lessons begin at y 882 (18 px visible) (Major S1, partly fixed). |
| Animation and interaction (code) | 15 | 4 | 12 | C1 fixed: no `DataReveal` around the lesson list (`ClassCalendarEnhanced.tsx:449-489`). The view change fades in with no exit and no `mode="wait"` (`PremiumCalendar.tsx:583-592`). The key uses `Disclosure`, and its choice is guarded in localStorage. |
| Functional completeness | 15 | 4 | 12 | Lessons counted without cancelled and holiday rows, with the difference said. Month and period labels whole. The address model is unchanged. The grid's "open at today's first lesson" (`TimeGridView.tsx:295-311`) does nothing when the window fits the box. |
| Navigation and discoverability | 10 | 5 | 10 | Back and the way back are unchanged and remain the best in the portal. "Back to classes" uses the profiles' recipe. |
| Responsive | 8 | 3 | 4.8 | The class tab strip is still cut ("Lead", adm-class-390 y 515) with no edge cue. On a phone the class page stacks four control rows (arrows, month, view switch, Add) before any lesson (y 561-757). The floating tools button covers "or" in "(not counting 2 cancelled or holiday)" (y 772-828). The Schedule phone puts three rows of chips above the grid (adm-schedule-week-390 y 376-524). |
| Accessibility | 7 | 4 | 5.6 | The week box count is now worded ("2 marked"). The key button has `aria-expanded`. The day-header counts ("2", "1", "—" under each date) are still unlabelled on screen and in the button's name (`TimeGridView.tsx:355-357`). |
| Performance | 5 | 4 | 4 | Payroll only on demand. Unchanged otherwise. |
| Design consistency | 5 | 4 | 4 | One back-link recipe. The crumb is still "Home > Classes > <class>" here and "Students > <name>" on a profile. |
| **Total** | | | **77.4 = 77** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The chip reads "Screen last checked in at 10:00 today" (adm-reception-1280 y 305). One filled button in the desk list (y 516). Approvals' intro line still sits 12 px over its first h2 (adm-approvals-1280 y 434 / 469, carried). |
| Information hierarchy | 15 | 4 | 12 | Desk queue first. Waiting requests come before "Recently decided", and approvals now put waiting before "Decided". The page shows two different feedback counts: the tab says "Feedback 2" (unread), the desk says "1 message … not approved yet" (Minor). |
| Animation and interaction (code) | 15 | 3 | 9 | Nothing moves (fine for reception). But the desk's "Review the messages" switches a tab strip that is off screen on a phone and at the fold on a desktop, with no scroll and no focus move (Major N4). |
| Functional completeness | 15 | 4 | 12 | R1: Data's tab is in `?sub=` (replace, unknown value dropped), and the link opens Sign-in accounts. R2: `whenOf` (Hanoi, 24 h, D MMM) for the chip, the feedback times, the helper and the TV command. Requests: "Decided by an administrator; the date was not recorded". The chip is computed once at load and never ages (Minor). |
| Navigation and discoverability | 10 | 4 | 8 | The access-card path is fixed. The menu still says "Reception TV" for a page titled "Reception display", and approvals still live under Automation. The reachability suite does not contain the new link (`grep sub=users scripts/pgtest/navigation-reachability.test.mjs`: none). |
| Responsive | 8 | 4 | 6.4 | adm-reception-390: rows stack, buttons are 44 px, the chip fits on one line. Floating tools button over "Manage" (adm-level-defence-1280 x 1200, y 842, carried). |
| Accessibility | 7 | 4 | 5.6 | `aria-label` on the Waiting and Decided lists, an h3 "Decided", and the decider written as text rather than a badge. |
| Performance | 5 | 4 | 4 | Unchanged reads. |
| Design consistency | 5 | 4 | 4 | Reception dates are now house style. `whenOf` is a page-local helper (`ReceptionTab.tsx:91-105`), not the `src/lib/date.ts` one R5 asked for. |
| **Total** | | | **77.0** | |

### 2.5 Admin navigation

No file of the admin shell changed in C2. `navSections.ts` gained `alsoOn` patterns, mostly for teacher entries, plus one for the admin's Lesson reports. `PWAInstallButton.tsx` changed only the phone header. Scores carried from R5 with the same evidence:

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The Install row is still the browser's grey bar in the sidebar (every 1280 shot y 808; adm-home-dark). |
| Information hierarchy | 15 | 4 | 12 | Grouping holds; records named in crumbs and the phone top bar. |
| Animation and interaction (code) | 15 | 4 | 12 | Admin tab change: new tab at once, opacity fade, only on change. |
| Functional completeness | 15 | 5 | 15 | `/admin?tab=data&sub=users` still lights "Data" (`navPathActive` is a subset match, `navSections.ts:230-237`). |
| Navigation and discoverability | 10 | 4 | 8 | The current sidebar entry is never scrolled into view ("Voices" cut at y 727). The crumb shapes still differ. |
| Responsive | 8 | 4 | 6.4 | The top bar is still two lines on the class Enrolments tab (adm-class-enrolments-1280 y 18 / 51). No edge cue on `UnderlineTabs`. |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, named crumbs. |
| Performance | 5 | 4 | 4 | Negligible. |
| Design consistency | 5 | 4 | 4 | Menu labels and page titles still differ ("Reception TV" vs "Reception display"). |
| **Total** | | | **83.0** | |

## 3. Findings, most severe first

No Blocker.

**[Major N1] The student Overview's "In class now" is an empty state for a child who is in a class: an admin section that looks empty while its data is ready** - `src/components/student/StudentOverviewTab.tsx:142-214`. The section lists only enrolments with no end date. Every other case gets an `EmptyState` with an inbox icon, "Every enrolment has an end date". On the same screen the header says "In 1 class now", the facts say "Classes now: Movers Sparks (Tue/Thu)", and the decision line says "Leaves Movers Sparks (Tue/Thu) on 5 Dec 2026" (adm-student-1280 y 297, 456, 566 against y 760-890). This was R5's Minor; it is raised to Major because it is exactly the owner's 30 Nov question, on the Overview, which is the first tab every profile opens on. - Why: the admin reads "empty" where the class, its teacher, its pattern and the child's rate are all known and already read. - Fix: build the section from `currentClassesOf(enrollments, hanoiToday())` (the header's rule, rows already on the page; `profileDecisions.ts` exports it). For a dated enrolment, add a fact "Leaves on 5 Dec 2026". Keep "Not in a class now" only when that list is empty. - File: `StudentOverviewTab.tsx` (ADM-PROFILES owner).

**[Major F1] (H2 residue) The family page shows the balance, but on a phone not on the first screen, and its own "Needs a decision" names a different decision** - `FamilyDetail.tsx:439-445` renders `FamilyBalance` after `ProfileHeader`, so after the five facts. `familyDecisions` (`profileDecisions.ts:262-295`) knows nothing of the balance. On adm-family-390 the first screen ends at the facts (y 820), and the only decision shown is "No family sign-in is linked" (y 392-470). The Balance heading would start below y 870. On 1280 it starts at y 748 (adm-family-1280; that shot shows the fixture's failed rpc, since `c1-family-three` does not stub it, so the ready state was not captured). - Why: the brief's administrator demonstration is "from home open an exception and the exact underlying record". The home calls this family the school's first decision; a phone admin who follows it lands where the page says the decision is a sign-in, and has to scroll past contact facts to find 4.200.000 ₫. - Fix: when `familyBalanceOf(...)` is `found`, add it as the FIRST decision ("4.200.000 ₫ owed from bills before November 2026." with the action "Open <child>'s bills", carrying `returnState` to this family). Pass it into `ProfileHeader decisions`; on a phone that row already renders before the facts. Keep the Balance section for the definition, the read time and the per-child links. Alternatively, give `FamilyBalance` `order` before the facts below `sm`. Drop the Section description, which repeats "bills before November 2026" a third time. Add a preview capture of `c2-family-balance` at 390 and 1280. - Files: `FamilyDetail.tsx`, `profile/profileDecisions.ts`.

**[Major S1, partly fixed] The Schedule's first screen still holds no lesson on a phone, and today's lessons are below the fold at 1280 x 900** - The key is folded and "Sync lessons" moved under the calendar (`PremiumCalendar.tsx:527-546`, `Schedule.tsx:54-58`). That moved the grid up about 120 px at 1280 and 230 px at 390. But the week's time window starts at the week's earliest lesson (13:00), and the whole window fits the box (`max-h-[max(26rem,70vh)]`, `TimeGridView.tsx:316-320`). The "open 30 minutes above today's first lesson" scroll (`:295-311`) therefore has nothing to scroll, and the page is not scrolled. Result: adm-schedule-week-390 ends on the empty 13:00 and 14:00 rows. In adm-schedule-week-1280 today's 17:30 boxes start at y 882 (18 px of 900). The C2 status (recipe step 7) says the opposite. - Why: the Schedule is where an admin goes to find today's lesson; the brief puts it in the first viewport on a phone. - Fix: (a) cap the grid box to the room left in the viewport (for example `max-h-[max(22rem,calc(100dvh-28rem))]`), so it scrolls internally and the existing anchor opens at today's first lesson; or trim the window to start 30 minutes before today's first lesson when today is shown, with a "Show from 13:00" button. (b) On a phone, fold the six filter chips behind one "Filters (n on)" button, as Students does (three rows, y 376-524). (c) Check both widths with a capture before claiming it. - Files: `calendar/TimeGridView.tsx`, `calendar/PremiumCalendar.tsx` / `CalendarFilters`, `schedule/GlobalCalendar.tsx`.

**[Major N4] "Review the messages" switches a tab the desk cannot see** - `ReceptionTab.tsx:221` `onOpenFeedback={() => setView("feedback")}` changes the controlled tab and nothing else. `UnderlineTabs` scrolls only its own strip sideways (`UnderlineTabs.tsx:52-77`). On a phone the tab strip is below all four desk rows (about y 1,050 in adm-reception-390), so pressing the button does nothing visible. On 1280 the strip is at the fold (y 855) and the messages are below it. When feedback is the first waiting item, this is the page's one filled button. - Why: approving visitor feedback is one of the four desk jobs the brief names; a primary action that appears dead invites repeated presses and a call to the owner. - Fix: after `setView("feedback")`, scroll the tab panel into view (`scrollIntoView({ block: "start" })`, instant when `useMotionLevel()` is off or the OS asks for reduced motion) and move focus to the Feedback panel's heading (`tabIndex={-1}`). The same applies to any other in-page desk action. - File: `ReceptionTab.tsx` (OPS).

**[Major N5] (outside the five scored interfaces, the owner's rule) Three Voices sections stay hidden until scrolled 30 % into view** - `src/components/admin/voice/ModelsSection.tsx:83`, `ReliabilitySection.tsx:66`, `VerificationSection.tsx:71` wrap their data in `DataReveal`: opacity 0 and a closed clip until 30 % of the block or 30 % of the viewport is in view (`fx/DataReveal.tsx:84-107`). Admin > Voices is in the admin menu ("Voices"). The C2 builder flagged it to the lead ("Needs the lead" 5); it is unchanged. - Why: the same failure as the class list (C1) and the home's figures (owner, 30 Nov). A section partly on screen, or open in a background tab, shows empty while its data is read. - Fix: remove the three `DataReveal` wrappers. If an entrance is wanted, use a once-per-load opacity fade on mount, with no clip and no wait for scroll. - Files: those three (Voices owner).

**[Minor] The one-line definition breaks its own line** - `AdminAlerts.tsx:833-857`: the disclosure button is `inline-flex min-h-hec-target` inside the `<p>`, so the second line box is 44 px tall. "credit." is left alone with a gap above it (adm-home-1280 y 654 / 686), and the phone has the same jump (adm-home-390 y 714 / 745). - Fix: keep the 44 px target without the line height, by putting `py-3 -my-3` (or `min-h-0` plus padding) on the inline button as `OverviewStats` does with `sm:-my-3`; or put the button on its own line under the sentence. Keep the sentence on one line at 1280 (`max-w-prose` is narrower than the column). - `AdminAlerts.tsx`.

**[Minor] "As read at" twice on one screen, and two live regions announcing the same thing** - Start here and the Money list each render `ReadAt` with a `role="status"` span (`AdminAlerts.tsx:126-137`; adm-home-1280 y 487 and 717). With `refetchOnMount: "always"`, every arrival and every focus after 30 s announces "Checking again…" twice. - Fix: one `ReadAt` per read on screen (the list's, or the lead's when it is the only balance), and one live region. - `AdminAlerts.tsx`, `home/LeadException.tsx`.

**[Minor] (H3 robustness) A recorded payment does not invalidate the balances** - Only request decisions invalidate (`EnrollmentRequestsManager.tsx:127-130`). The family page refetches only once the answer is 30 s old (`everyMount: false`). Coming back to the family within 30 s of its last read shows the pre-payment figure, with its old time. - Fix: invalidate `["admin-balances-to-check"]` and `["admin-alerts-queues"]` from the payment dialogs' success handlers (record payment, family payment, batch). - lead names the payment owner.

**[Minor] The way back does not stack** - Home -> family ("Back to Home") -> "Open X's bills" -> the student's "Back to Gia đình Hoàng" -> the family page again, now "Back to families". `BackLink` passes `back.state`, which is undefined for a `returnTo` link (`returnPath.ts:219`), so the family's own origin is lost. - Fix: let `returnState` carry the parent's `returnTo` (a `then` field), and have `returnLink` hand it back as `state`. - `class/returnPath.ts`, `profile/returnPath.ts`.

**[Minor] The directory memory outlives sign-out** - `hec.directory.<students|teachers|families>` in sessionStorage holds the last typed name (`returnPath.ts:101-150`), and sign-out removes nothing (grep: no `sessionStorage` clear outside `adminUnlock.ts`). On a shared desk PC, the next admin in the same tab gets the previous one's search back on Back or reload. - Fix: clear the three keys in the sign-out path. - `useAuth` / sign-out (lead).

**[Minor] "· 2 marked" is cut to "· 2 …" in narrow week boxes** - `TimeGridView.tsx:198` keeps `truncate` on the meta line that C2 lengthened (adm-schedule-past-1280 x 973-1071, y 647). It is an unlabelled number again, now with an ellipsis. - Fix: let the meta line wrap (`whitespace-normal`), or put "2 marked" on its own line under the times. - `TimeGridView.tsx`.

**[Minor] Unlabelled day counts in the week header** - "2", "1", "—" under each date (adm-schedule-week-1280 y 557; `TimeGridView.tsx:355-357`). The button's name reads "Mon 30 2". - Fix: "2 lessons" (or sr-only " lessons"), "No lessons" for the dash. - `TimeGridView.tsx`.

**[Minor] "Sync lessons for a month" is now under the whole calendar** - In week view it sits below a 600-1000 px grid (`Schedule.tsx:54-58`); only the empty week shows it on the first screen (adm-schedule-empty-1280 y 770). - Fix: a quiet "Sync a month" button in the page header's actions (it is the page's only admin tool), which opens the same `SessionGenerator` in a dialog or `Disclosure`. - `Schedule.tsx`.

**[Minor] The class page on a phone** - four rows of controls before the first lesson (adm-class-390 y 561-757). The figures `dl` splits "Lessons this month" over two lines beside a wrapped value, and the floating tools button covers "or" (y 772-828). - Fix: month arrows and the List/Month switch on one row, Add a lesson full width under them; each figure as one stacked line ("Lessons this month: 2", the parenthesis beneath); `pb-24` already exists on profiles, give the class page the same room. - `ClassCalendarEnhanced.tsx`, `ClassDetail.tsx`.

**[Minor] The TV chip never ages** - `ScreenStatus` computes `minutes` at render (`ReceptionTab.tsx:326-342`). The reception query has no `refetchInterval` and focus refetch is off app-wide, so "Screen on now" stays on a desk page left open all morning, even after the TV drops. - Fix: refetch `reception_settings` every 60 s (only that row), or re-render the chip each minute and add the read time. - `ReceptionTab.tsx`.

**[Minor] Two feedback counts on one page** - the tab "Feedback 2" counts unread (`ReceptionTab.tsx:205, 231`); the desk says "1 message the sender agreed to show on the screen, not approved yet" (`:206, 289-291`; adm-reception-1280 y 599 vs y 855). - Fix: label the tab count ("Feedback · 2 unread"), or make the desk line "1 to approve for the screen, 2 unread in all". - `ReceptionTab.tsx`.

**[Minor] The reachability suite lacks the new access-card link** - `navigation-reachability.test.mjs` has no `sub=users` case (C2 "Needs the lead" 2), and its stale `/schedule?date=` note remains. - lead.

**[Minor, carried] Not changed in C2** - `calculate-payroll` on every home arrival (`useFinanceSummary.ts:63`). Class tab strip with no edge cue (`UnderlineTabs`). Approvals `pt-4` (`AutomationTab.tsx`). `Section` squeezing its heading at 375 (R2 m1). `RowItem` takes no history state, so the family's phone child rows go "Back to students". `listUsers` on all three profiles. Shell: the Install row in the sidebar, the current entry never scrolled into view, crumb shapes, the two-line top bar on class Enrolments (adm-class-enrolments-1280 y 18 / 51), and the floating tools button over "Manage" / "Modify enrolment" (adm-level-defence-1280 y 842; adm-class-enrolments-1280 y 884). Menu labels vs page titles. No `src/lib/date.ts` house helper (`whenOf` is page-local).

**[Process] Builder claims not borne out** - C2-ADM recipe step 7 ("At 1280 x 900: today's first lesson … is visible without scrolling") is contradicted by adm-schedule-week-1280. The R6 shot list includes neither `c2-family-balance` nor `c2-data-access-cards`, so H2's ready state and R1's landing tab were not rendered for this review. Ask for those captures before the next round.

## 4. R5 finding -> state

| R5 finding | State | Evidence |
|---|---|---|
| Major H1 "Unpaid in N past months, the oldest …" | **Fixed (interim)** | Words removed everywhere; `months_unpaid` and `oldest_unpaid_month` mapped and never shown; badge "Balance to check"; definition says what is and is not counted (`adminBalances.ts:20-25, 196-205`; suite "H1: no screen prints…"). The months-still-unpaid SQL is proposed in the status file and not applied (owner). |
| Major H2 family page shows no money | **Partly fixed** | A Balance section from the same read with every state and per-child bill links (`FamilyDetail.tsx:81-174`). Not on a phone's first screen, and not in the page's decisions (Major F1). |
| Major H3 just-paid family stays 5 min | **Fixed** | `FRESH_ON_RETURN` (`AdminAlerts.tsx:91-95`), "As read at … Checking again…", request decisions invalidate both counts. Payments do not invalidate (Minor). |
| Major P1 long names squeezed | **Fixed** | `actionsPlacement="below"` (`PageHeader.tsx:113-152`); adm-student-1280 and adm-teacher-1280 names on one line; class title over two lines with actions below. |
| Major C1 class list behind DataReveal | **Fixed** | Wrapper removed (`ClassCalendarEnhanced.tsx:449-489`). |
| Major S1 Schedule first screen | **Partly fixed** | Key folded, Sync moved; still no lesson at 390, today's lessons at y 882 of 900 at 1280 (Major S1 above). |
| Major R1 access cards wrong tab | **Fixed** | `?sub=` in `DataTab.tsx:46-77`; link `/admin?tab=data&sub=users`; sentence names the real tab. Reachability case missing (Minor). |
| Major R2 "… 10:00:00 AM ago" | **Fixed** | `whenOf` (`ReceptionTab.tsx:91-105`); adm-reception-1280 y 305 "Screen last checked in at 10:00 today". |
| Minor "1" on balance rows | **Fixed** | `single` rows show no figure (`AdminAlerts.tsx:913-916`); no "Unpaid" badge on list rows. |
| Minor lone words in money lines | **Fixed in the rows; new orphan** | Month and ", for the family" nowrap; the new definition line leaves "credit." alone (Minor above). |
| Minor bare owing names | **Fixed** | "Owing: …" (`owingWords`). |
| Minor five-line definition | **Fixed** | One line plus disclosure; its line height is now uneven (Minor above). |
| Minor Start here waits for the slowest read | **Fixed** | `d.lead.state === "pending"` only (`LeadException.tsx:138`). |
| Minor US-order date | **Fixed** | "Monday 30 November" (`OverviewTab.tsx:58`). |
| Minor calculate-payroll every arrival | **Not fixed** | `useFinanceSummary.ts:63` unchanged. |
| Minor Overview "In class now" contradiction | **Not fixed, raised to Major N1** | `StudentOverviewTab.tsx:142-214`; adm-student-1280 y 760-890. |
| Minor profiles always "Back to <directory>" | **Fixed, with residue** | `returnTo` first (`returnPath.ts:214-224`); the chain does not stack; phone child rows carry no state. |
| Minor child names in the address | **Fixed** | Search kept in sessionStorage and history state; old `?q=` / `?from=` read once and removed. Not cleared at sign-out (Minor); the rule is not yet written into the contract (lead). |
| Minor "Needs a decision" under the facts on a phone | **Fixed** | `order-2 sm:order-3` (`ProfileHeader.tsx:332`); adm-student-390 y 576. |
| Minor "Reset filters" floats on a phone | **Fixed** | adm-students-filtered-390 y 433. |
| Minor family UTC month and swallowed hold failure | **Fixed** | `hanoiToday()`, "Sibling-discount holds could not be loaded" (`FamilyDetail.tsx:206-241, 529-533`). |
| Minor class figures' baselines and count | **Fixed** | `items-center`, count excludes cancelled and holiday with the difference said. |
| Minor two way-back recipes | **Fixed (not in `aurelia/`)** | `BackLink` shared by profiles, class page, Enrolment changes. |
| Minor calendar `mode="wait"` | **Fixed** | `PremiumCalendar.tsx:583-592`. |
| Minor class tab strip cut, no cue | **Not fixed** | adm-class-390 y 515. |
| Minor unlabelled numbers and split dates | **Fixed; regression** | "2 marked" and whole date halves; the label is now truncated in narrow boxes; day-header counts still unlabelled. |
| Minor two filled buttons at the desk | **Fixed** | adm-reception-1280 y 516 only. |
| Minor "Decision date not recorded by an administrator" | **Fixed** | adm-requests-1280 y 655. |
| Minor approvals: waiting first, name badge, hyphen, `pt-4` | **Fixed except `pt-4`** | Waiting list, then "Decided" with "Decided <day> <time> by <name>." in text; intro still 12 px over the h2 (adm-approvals-1280 y 434 / 469). |
| Minor shell (Install row, sidebar scroll, crumbs, two-line top bar, floating button) | **Not fixed** | Every 1280 shot y 808; adm-class-enrolments-1280 y 18 / 51; adm-level-defence-1280 y 842. |
| R2 sys-ops m1 (Section squeezes its heading) | **Not fixed** | `Section.tsx` unchanged. |
| R2 sys-ops m11 (one date helper) | **Partly** | Reception now in house style through a page-local `whenOf`; no shared helper. |

## 5. Genuinely good: keep

- H1 handled honestly. When the server's figure could not support the sentence, the sentence went, the fields stayed in the mapping, and the replacement SQL went to the owner instead of a browser estimate. The definition now says what is not counted (this month's bills and payments).
- `FamilyBalance` states: failed is never "nothing owed"; a missing family in a cut answer and beside unreadable rows are said apart; children are matched to `child_names` by exact name, and the fallback says "Each child's bills" without calling anyone owing.
- "As read at HH:MM" with "Checking again…" over a cached answer: honest freshness without a spinner, Hanoi clock, 24 h.
- `PageHeader actionsPlacement` as an opt-in prop with the default unchanged, so every other caller kept its layout.
- The directory privacy model: filters (ids, switches, sort) in the address, names in tab memory and history state, old links read once and cleaned with `replace`, and the memory honoured only for the profile it was left for.
- Data's `?sub=` (replace, first tab omitted, unknown value dropped) and `whenOf` ("at 10:00 today", "yesterday at 18:42", "on 29 Nov at 18:42").
- C1's removal of the scroll reveal, and the approvals split into Waiting and Decided with the decider in words.

## 6. Could not judge

- Motion: reduced motion forced in every shot; all motion judged from code (Welcome, lead rule, profile arrival, `Disclosure`, calendar fade).
- `c2-family-balance` (H2's ready, none, cut and failed states) and `c2-data-access-cards` (R1's landing tab) were not in the R6 capture set. `adm-family-*` shows the failed state only because `c1-family-three` does not stub the rpc (fixture, not page).
- Home below the first viewport: the school's figures (now read at once, by code), Points, the Teaching and Front-desk groups, the queue rows under Money.
- Dialogs (register sheet, cancel, approve, payment), the session drawer, the Schedule's Month and List views, the class Month grid, the access-card tool.
- 768 / 1024 / 1440 widths, dark mode beyond the home, 200 % zoom, screen-reader output, contrast of the caption text.
- Whether live data shows "In class now" empty for many children (depends on how many enrolments carry an end date).

## 7. What it would take to reach the bar

- Home (95): F1 on the destination, the definition line's leading, one `ReadAt` and live region, payment invalidation, the Install row drawn by the app, and a payroll-free Collected. Then a full-page capture at 390 / 1280 / 1440, light and dark, with the figures and Points. Visual and Functional to 5 are the last points.
- Directories and profiles (90): N1, F1, the stacked way back, `RowItem` with state, and a one-user lookup instead of `listUsers`.
- Class and Schedule (90): S1 proven by a capture at both widths, the phone control rows folded, the truncated and unlabelled counts, the tab-strip edge cue, and the class page's phone figures.
- Reception and tools (90): N4, the ageing chip, one feedback count, menu labels equal to page titles, `pt-4` on approvals, and captures of Feedback, The screen and the access-card flow at 390.
- Navigation (90): the shell items listed since R4, which no round has taken.
