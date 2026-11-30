# R5-ADMIN: independent review of the administrator portal, continuation round C1

Reviewer: independent (built nothing here, wrote none of R1-R4).
Code: worktree `aurelia-cont`, branch `aurelia/cont` at `15202f8b`; this round read as `git diff 0cce513d..HEAD` over `src/components/admin/**`, `src/pages/{Admin,StudentDetail,TeacherProfile,FamilyDetail,Students,ClassDetail,Classes,Schedule,ReceptionFeedback}.tsx`, `src/components/{calendar,schedule}/**`, `src/lib/{adminBalances,breadcrumbs,navSections,classColors}.ts`, `src/hooks/useIdentity.ts`, plus the primitives they use (`aurelia/{PageHeader,Section,UnderlineTabs,TextLink,DataTable}.tsx`, `fx/{DataReveal,Arrive,motion}.ts*`) and `supabase/migrations/20261130110000_admin_balances_to_check.sql`. Builders' notes: `status/C1-{AUTH-HOME,ADM-PROFILES,ADM-CLASSES,OPS,ADM-SYS}.md`; ledger "Continuation round C1", checkpoints 1-4.
Screenshots: `scratchpad/aurelia-cont-shots/r5/admin/*.png` (made-up data, reduced motion forced, one viewport tall; 390 px shots are a phone frame). Nothing was built, type-checked, run or queried. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

## 1. Verdict

- Admin home: **79/100 - NEEDS REFINEMENT** (R4 81)
- Directories and profiles (student, teacher, family): **75/100 - NEEDS REFINEMENT** (R2 directories 80, profiles 66)
- Class workspace, Schedule and session dialogs: **70/100 - NEEDS REFINEMENT** (R2 class 70, Schedule 66)
- Reception, enrolment requests, approvals, Level Defence, data tools: **70/100 - NEEDS REFINEMENT** (R2 71-74)
- Admin navigation: **83/100 - NEEDS REFINEMENT** (R4 81)

The round fixed most of what R4 and R2 named, and the work is real: the server balance read, the "Start here" block, profiles that share one header with a decision line, searches and periods carried in the address, Back that closes a lesson sheet, past lessons readable. The home score does not rise because this review found two new money-truth and destination defects on its lead row (the "unpaid since" words and the family page that shows no money), and a third that leaves a just-paid family at the top for five minutes. The other surfaces fall short on composition that a screenshot shows at once (long names squeezed to three lines beside the header buttons; the Schedule's legend pushing every lesson off a phone's first screen) and on two reception defects any desk user meets every morning.

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Start here is calm and well set (adm-home-1280 y 330-515: eyebrow, serif name, badge, three lines, one button); but "family" is left alone on a line (y 881), "2026" alone at 390 (y 437), a brass "1" sits beside each balance (x 738, y 732 / 832), and the Install bar is still the browser's grey strip (y 808; glows in adm-home-dark). |
| Information hierarchy | 15 | 4 | 12 | The top verified exception, its record, reason and one action lead on both widths (adm-home-390 y 260-560), queues and Today beside it; but the figure "1" next to "Unpaid in 2 past months" reads as a month count, and a five-line definition sits before the first balance on a phone (y 650-760). |
| Animation and interaction (code) | 15 | 4 | 12 | Welcome once a Hanoi day; the lead's brass rule draws once (`LeadException.tsx:67-73`, `useFirstArrival("admin-home-lead")`, calm fade, off still); Admin tab change no longer waits for an exit (`Admin.tsx:85-101`, `motionDur.page`, only when the tab changes); money never animated. Correct, quiet, not exceptional. |
| Functional completeness | 15 | 3 | 9 | Server read with loading / failed / empty / cut / unreadable states (`AdminAlerts.tsx:433-477, 850-868`; adm-home-legacy shows the failure path), but the lead row's reason can be false (Major H1), a family balance opens a page with no money on it (Major H2), and a payment made from that path leaves the family at the top for up to 5 minutes (Major H3). |
| Navigation (home links) | 10 | 4 | 8 | Every target exists and a child balance opens `?tab=tuition`; the family target cannot show the exception; the profile's "Back to families" does not return to Home. |
| Responsive | 8 | 5 | 8 | 390: greeting, sentence, Start here and a full-width 52 px action in the first viewport, nothing cut, no sideways scroll (adm-home-390). |
| Accessibility | 7 | 4 | 5.6 | One composed name per row and for the lead (`balanceSentence`, `rowName`), skeleton `role="status"`, ErrorState `role="alert"`; h1 is the greeting, not the page's name; small-caption contrast not measurable. |
| Performance (code) | 5 | 4 | 4 | Every-past-bill download gone (one STABLE rpc); marks paged; but `useFinanceSummary` now runs `calculate-payroll` (whole school) on every arrival since `WhenNear` was removed (owner's request; cost noted, Minor). |
| Design consistency | 5 | 4 | 4 | Tokens and primitives only; date eyebrow "MONDAY, NOVEMBER 30" (`OverviewTab.tsx:57`, US order) where every other admin page writes "30 Nov 2026"; home's decision emphasis is brass, the profiles' is warn. |
| **Total** | | | **78.6 = 79** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | One header for three profiles (good), but a long name is squeezed into a ~260 px column beside the buttons: "Nguyễn / Hoàng Phương / Thảo Nguyên" on three serif lines at 1280 with 450 px empty to its right (adm-student-1280 y 243-342; teacher y 242-292) - Major P1; phone actions in three widths (adm-student-390 y 412 full, y 468 auto-left, y 524 centred). |
| Information hierarchy | 15 | 4 | 12 | Facts once, "Needs a decision" from rows already read, one filled action; the Overview's first section "In class now" shows an empty state for a child the header says is "In 1 class now" (adm-student-1280 y 797-880; `StudentOverviewTab.tsx:203-211`). |
| Animation and interaction (code) | 15 | 4 | 12 | `ProfileArrival`: once per record per page load, reading order inside 320 ms, calm = fade, off/OS = none, `initial` read on mount only (`ProfileHeader.tsx:48-87`); legacy `dur.reveal` instead of the semantic tokens. |
| Functional completeness | 15 | 4 | 12 | Search/filters in the address with `replace` (`useDirectoryParams.ts`), `from=` validated to the directory's own path (`returnPath.ts:89-103`), "Linked; the address could not be loaded" instead of "Not linked", "Could not be loaded" for teacher roles; residue: the family's sibling-hold read swallows a failure and uses the UTC month (`FamilyDetail.tsx:85-101`). |
| Navigation and discoverability | 10 | 4 | 8 | "Back to students (filtered)" returns to the same search and sort (status file steps 1-5, consistent with code); the back link ignores an origin that is not the directory (from Home it says "Back to families"). |
| Responsive | 8 | 4 | 6.4 | Filters fold behind "Filters (1 on)", More beside the name (adm-students-filtered-390); "Reset filters" floats centred on its own (y 501); "Needs a decision" begins at the fold on a phone (adm-student-390 y 816). |
| Accessibility | 7 | 4 | 5.6 | 44 px back link and decision actions (`TextLink` min-h), `aria-expanded` on Filters, named More buttons, h1 > h2. |
| Performance | 5 | 3 | 3 | Still `manage-admin-users listUsers` (every user) on all three profiles for one e-mail (backend, acknowledged). |
| Design consistency | 5 | 4 | 4 | Same header recipe, "Status" wording, exception-only badges; the class page's way back is a different recipe (Minor C5). |
| **Total** | | | **75.0** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Class title in three lines beside two buttons (adm-class-1280 y 214-314, same cause as P1); "Lessons this month 4" and "Staff pay this month Show" on two baselines (y 595 vs 608); past lessons now legible on sunken, ticks and bans (adm-schedule-past) - a real gain. |
| Information hierarchy | 15 | 3 | 9 | The class list says "· 2 marked", badges worded; but the Schedule opens on a legend of three lines (six on a phone) and controls; at 1280 x 900 the box shows an empty 13:00-15:30 and today's lessons are below the fold; at 390 no lesson is in the first viewport (Major S1). |
| Animation and interaction (code) | 15 | 3 | 9 | Moving brass line on the view switches; but the class's lesson list is behind `DataReveal` (hidden until 30 % is in view, `ClassCalendarEnhanced.tsx:442`) - the very pattern the owner reported on 30 Nov (Major C1); the calendar view cross-fade uses `AnimatePresence mode="wait"` (`PremiumCalendar.tsx:520`), the wait R4 asked Admin to drop. |
| Functional completeness | 15 | 4 | 12 | `?view/date/session/month/status` in the address, deep link vs pushed entry told apart before closing (`GlobalCalendar.tsx:331-347`), staff pay only on "Show", shaped skeleton, two kinds of empty state with a next step (adm-schedule-empty), guard dialogs untouched; "Lessons this month" counts cancelled and holiday rows (`:186-189`). |
| Navigation and discoverability | 10 | 5 | 10 | Classes search survives the class page and Enrolment changes round trip; Back closes the sheet and keeps the month; Back from the lesson report reopens it; the session drawer now links the real report route. The best-composed return paths in the admin portal. |
| Responsive | 8 | 3 | 4.8 | Class tab strip still cut ("Lead", adm-class-390 y 519) with no edge cue; "November / 2026" between the arrows (y 577/603); "30 Nov – 6 / Dec" (adm-schedule-week-390 y 517-545); hour gutter sticky now (code). |
| Accessibility | 7 | 4 | 5.6 | State = icon + word everywhere (legend, boxes, agenda `StatusBadge`), `aria-pressed` chips, full label as the box's name; the week box's "· 2" is an unlabelled number on screen. |
| Performance | 5 | 4 | 4 | Payroll only on demand; the first read asks for the dates shown; `useMinWidth`/`useIsPhone` remounts remain. |
| Design consistency | 5 | 4 | 4 | One vocabulary with the teacher day ("Register not marked", "Lesson held"); back-link recipe differs from the profiles. |
| **Total** | | | **70.4 = 70** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | The header's status chip reads "Screen last checked in 11/30/2026, 10:00:00 AM ago" (adm-reception-1280 y 305; Major R2); two filled buttons stacked in "Next at the desk" (y 516, 587); approvals' first h2 sits 12 px under the intro line (adm-approvals-1280 y 434/469); requests and data pages are clean. |
| Information hierarchy | 15 | 4 | 12 | Desk queue first, then the tabs; waiting requests before "Recently decided"; Level Defence leads with "Waiting on someone" filters; the approvals list titled "Waiting for a second administrator" shows a decided request first (y 833-888). |
| Animation and interaction (code) | 15 | 3 | 9 | Nothing new moves; named confirmations keep the server's refusal in the dialog (`ApprovalInbox.tsx:281-321`). Ordinary. |
| Functional completeness | 15 | 4 | 12 | Counts that fail say so with Try again (`ReceptionTab.tsx:249-256`), decided requests with date and "by an administrator", feedback's "What happens next" in EN/VI by consent, approvals refusal kept in the dialog, TV contract untouched (`git diff` of `public/reception-tv` and `reception-feed` empty). |
| Navigation and discoverability | 10 | 3 | 6 | "Open access cards" opens Data on Export and import and names a tab that does not exist (Major R1); menu "Reception TV" opens "Reception display", "Data" opens "Data management", approvals live under "Automation". |
| Responsive | 8 | 4 | 6.4 | adm-reception-390: rows stack, buttons 44 px, text whole; the long chip wraps to two lines (y 275-297). |
| Accessibility | 7 | 4 | 5.6 | `role="status"` on the count, `aria-pressed` on the Level Defence filters, `lang="vi"` on the thank-you lines; badge used for a person's name ("by Thầy Lê Quốc Bảo"). |
| Performance | 5 | 4 | 4 | Two small reads added (head count, last 8 decided). |
| Design consistency | 5 | 3 | 3 | `toLocaleString()` for three dates on Reception (`ReceptionTab.tsx:298, 819, 900`: browser locale, US order, seconds) beside "28 Nov 2026" on Requests; "Done alone - please read" with a hyphen; five date helpers still (R2 m11). |
| **Total** | | | **70.0** | |

### 2.5 Admin navigation (sidebar, top bar, breadcrumbs, palette, tabs)

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Quiet groups, lit entry; the Install row is still the browser's own grey bar under the account (every 1280 shot y 808, light grey on the dark sidebar in adm-home-dark). |
| Information hierarchy | 15 | 4 | 12 | Grouping and names hold; detail pages now named by their record (adm-student-1280 crumb "Students > Nguyễn Hoàng Phương Thảo Nguyên"; phone top bar the full name, adm-student-390 y 17-38). |
| Animation and interaction (code) | 15 | 4 | 12 | Admin tab change: new tab at once, 320 ms opacity, only on change, never on first load (`Admin.tsx:79-101`). |
| Functional completeness | 15 | 5 | 15 | Every entry opens a route its role may open; the admin lands on `/admin` (`Dashboard.tsx:20`); admin crumbs under `/teacher` start at Home (`breadcrumbs.ts:147-152`). |
| Navigation and discoverability | 10 | 4 | 8 | R4 Major 2 fixed; the current entry is still never scrolled into view in the sidebar (no `scrollIntoView` in `Layout.tsx`); crumb shapes still differ ("Students" alone, "Home > Classes", "Schedule" alone, "Home > Reception TV"). |
| Responsive | 8 | 4 | 6.4 | Selected tab now scrolled into view (`UnderlineTabs.tsx:52-75`) but still no edge cue for hidden tabs; the top bar grows to two lines on the class Enrolments tab (adm-class-enrolments-1280 y 18/51), so the page shifts on a tab change. |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, named crumbs, screen readers now hear the record's name, not "Detail". |
| Performance | 5 | 4 | 4 | Negligible. |
| Design consistency | 5 | 4 | 4 | Two tab-strip behaviours remain (SectionTabs fades, UnderlineTabs does not); menu labels and page titles differ on three pages. |
| **Total** | | | **83.0** | |

## 3. Findings, most severe first

No Blocker.

**[Major H1] "Unpaid in N past months, the oldest <month>" counts months that CLOSED unpaid, not months still unpaid, so the home's lead row can name a debt that was paid long ago** - `supabase/migrations/20261130110000_admin_balances_to_check.sql:32-35` counts every past bill whose own closing (`total + carry_in_debt - carry_in_credit - recorded_payment`) was above 0 and takes the earliest such month; `src/lib/adminBalances.ts:173-182` words it as a present state ("Unpaid in 3 past months, the oldest August 2026", adm-home-1280 y 456). A family that paid October 2025 late (in November 2025) and owes only October 2026 reads "Unpaid in 2 past months, the oldest October 2025"; a family that always pays one month late reads "Unpaid in 12 past months" while owing one month. For a family the count is the max over children and the oldest the min over children (`:46`), which can come from two different children. - Why: this is the reason line of the one decision the home puts first; it tells the admin what to say on the phone to a family, and on money a wrong "since" is a wrong accusation. - Fix: a new migration (owner pastes) that returns, per child, the month after the latest past month whose `carry_out_debt` was 0 (or the first bill) as `unpaid_since`, and the months from it to the latest as `months_unpaid`; for a family, report the oldest `unpaid_since` and name that child. Until it is live, drop the second line (`unpaidWords`) from the home rather than show it, or word it "Left unpaid at the close of N past months" with no "oldest". Add cases (late-every-month, paid-then-late-again, two children) to `admin-balances.test.mjs`. - Files: new migration; `src/lib/adminBalances.ts`; `scripts/pgtest/admin-balances.test.mjs` (lead).

**[Major H2] A family balance - the usual case - opens a family page that shows no balance, no bill and no payment** - `adminBalances.ts:72-76` links a family row to `/families/<id>`; `src/pages/FamilyDetail.tsx` reads and shows contact, sign-in, sibling discount and children only (no `invoices`, `Money` or payment component on the page; adm-family-1280). Its children rows open `/students/<id>` on Overview, not Tuition. - Why: the brief's demonstration is "from home open an exception and the exact underlying record"; the admin who presses "Open the family" for 4.200.000 ₫ lands where the figure, its months and the way to record a payment are all absent, and must open each child's Tuition tab by hand. - Fix (no new read): send a family balance to the Tuition tab of the first owing child (`/students/<id>?tab=tuition`, the server already returns `child_names`; return the owing child ids from the function in the same migration as H1), with the action worded "Open <child>'s bills"; or, as the lead decides, give the family page a "Bills" section that lists each child's latest bill (a read change, named). At the least, children rows on the family page link to `?tab=tuition` when the page is opened from a balance (history state, as ClassDetail does with `returnTo`). - Files: `src/lib/adminBalances.ts`, `src/components/admin/AdminAlerts.tsx`, `src/pages/FamilyDetail.tsx` (lead names the owner).

**[Major H3] A family just paid stays at the top of "Start here" for up to five minutes, with no time stamp** - `useBalancesToCheck` and `useAdminQueues` keep `staleTime: 5 * 60 * 1000` (`AdminAlerts.tsx:85, 257`), the app sets `refetchOnWindowFocus: false` (`App.tsx:105`), and no payment path invalidates `["admin-balances-to-check"]` or `["admin-alerts-queues"]` (grep: no caller). Remounting Home within five minutes therefore shows the cached answer. The same holds for an enrolment request just approved (Reception's desk count and the home queue). - Why: the path Start here invites (open, record the payment, come back) ends on the same family still "owing 4.200.000 ₫"; an admin may think the payment failed and record it again. - Fix: `refetchOnMount: "always"` on these two queries (one STABLE rpc and four head counts), and invalidate both keys from the payment and request-decision success handlers; if a cached answer is shown while refetching, say "Checking again…" beside the Money caption. - Files: `AdminAlerts.tsx` (AUTH-HOME), payment dialogs and `EnrollmentRequestsManager.tsx` (lead names).

**[Major P1] Long names are squeezed into a narrow column by the header's buttons at desktop width** - `src/components/aurelia/PageHeader.tsx:93-120` puts the title block (`max-w-3xl`) and the actions (`lg:shrink-0`) in one `lg:flex-row`; the profile adds a 150 px avatar column (`ProfileHeader.tsx:274-295`). Result: "Nguyễn / Hoàng Phương / Thảo Nguyên" on three serif lines with empty space to its right (adm-student-1280 y 243-342), "Cô Đỗ Thị Thanh / Hương Giang" (adm-teacher-1280 y 242-292), "Tiếng Anh Giao Tiếp Thiếu / Niên Nâng Cao (tối thứ / Hai và thứ Tư, phòng 2)" (adm-class-1280 y 214-314). - Why: the brief asks to "inspect a long Vietnamese name"; the record's name is the page's anchor, and a three-line display title pushes facts and decisions down while the right half of the header is empty. - Fix: on record pages put the actions on their own row under the status line (a `PageHeader` prop such as `actionsPlacement="below"`, used by `ProfileHeader` and `ClassDetail`), so the title takes the full measure (`max-w-[40ch]` for balance) and the buttons align left with the meta; on a phone make every action child full width (wrap `AIReportDialog`'s trigger so `[&>*]:w-full` reaches the button, adm-student-390 y 468). - Files: `aurelia/PageHeader.tsx` (lead), `profile/ProfileHeader.tsx`, `pages/ClassDetail.tsx`.

**[Major C1] The class page's lesson list is hidden until it scrolls 30 % into view - the failure the owner reported on the home on 30 Nov** - `src/components/admin/class/ClassCalendarEnhanced.tsx:442` wraps the month's lessons in `DataReveal` (`fx/DataReveal.tsx:76-90`: opacity 0 and a closed clip until 30 % of the block, or 30 % of the viewport, is visible). At 1280 x 900 the list starts near y 750 (adm-class-1280); a month of 12 lessons (~660 px) needs ~200 px visible, so on arrival the admin sees the filters and empty space; on a phone the list starts below the fold; in a background tab it can stay empty. The screenshots show the rows only because reduced motion forces level "off". - Why: the owner's own words ("why are the school's figures empty?") describe exactly this; the lesson list is the workspace's main content, not a chart. - Fix: remove the `DataReveal`; if an entrance is wanted, a once-per-month opacity fade on mount (no clip, no wait for scroll), as the home now does. - File: `ClassCalendarEnhanced.tsx` (ADM-CLASSES).

**[Major S1] On a phone the Schedule's first screen holds no lesson; on a 1280 x 900 desktop today's lessons are below the fold** - `src/components/schedule/GlobalCalendar.tsx:120-138` always draws a six-item legend above the grid; with the header, "Sync lessons for a month", the date row, view switch and filters, the first lesson box starts at y ~825 of 844 (adm-schedule-week-390: legend y 328-485, "9 lessons" y 802). At 1280 the grid box opens at its first hour (13:00) because the week is short enough not to scroll, so the first view is the legend and an empty 13:00-15:30 band (adm-schedule-week-1280 y 585-900); the builder's "opens at today's first lesson" holds only inside the box. - Why: the Schedule is where the admin goes to find a lesson; the brief puts the action in the first viewport on a phone. - Fix: collapse the legend into one "What the colours mean" disclosure (fx `Disclosure`, closed by default, remembered per viewer in localStorage) placed after the grid's header row or under the count line; on a phone move "Sync lessons for a month" into the page's overflow or below the calendar; then check that today's first lesson is visible in the first 1280 x 900 view. The legend is also drawn on the teacher pages that use `GlobalCalendar`, so the same change helps them. - File: `GlobalCalendar.tsx` (ADM-CLASSES), `pages/Schedule.tsx`.

**[Major R1] "Open access cards" opens the wrong tab and names a tab that does not exist** - `src/components/admin/tabs/ReceptionTab.tsx:273-276`: "Open Data, then Student and parent logins, to issue or print one" + `Link to="/admin?tab=data"`. Data's tabs are Export and import, Integrity scan, Sign-in accounts, Administrators, Raw log, Demo access (`DataTab.tsx:38-43`); the card tool is "Student access and recovery" inside **Sign-in accounts** (`DataTab.tsx:681-685`, `StudentAccessManager.tsx:207`); `UnderlineTabs ... defaultValue="backup"` is not URL-driven, so the button lands on Export and import. - Why: access cards are one of the four desk jobs the brief names; a parent is standing at the desk, and the page sends staff to the export screen with instructions to find a tab that is not there. - Fix: make Data's tab URL-driven (`useTabParam("sub")` or `?view=`, as other admin tabs do), link `/admin?tab=data&sub=users`, and change the sentence to "Opens Data > Sign-in accounts, Student access and recovery". Add the link to `navigation-reachability.test.mjs`. - Files: `ReceptionTab.tsx` (OPS), `DataTab.tsx` (ADM-SYS).

**[Major R2] The TV status chip is a broken sentence with a US-format date whenever the TV has been off for two hours** - `ReceptionTab.tsx:298`: `Screen last checked in ${minutes < 120 ? `${minutes} min` : seen.toLocaleString()} ago`. After two hours it reads "Screen last checked in 11/30/2026, 10:00:00 AM ago" (adm-reception-1280 y 305; adm-reception-390 y 275-297) - every morning before the TV wakes. `toLocaleString()` follows the browser: on 1 December a Vietnamese admin reads "12/1/2026" as 12 January. Lines 819 (feedback time) and 900 (reception computer) do the same. Pre-existing since `c44b2461`, in scope because it is the page header's only status. - Why: the chip exists to tell the desk whether the TV is alive; it should be the clearest line on the page, and a date that can be read as another month is a truth defect. - Fix: "Screen last checked 25 min ago" under two hours, "Screen last checked today at 10:00" / "on 29 Nov at 18:42" otherwise, through the house short date and a 24 h clock (one helper in `src/lib/date.ts`, R2 m11); the same helper for lines 819 and 900. - File: `ReceptionTab.tsx` (OPS); `src/lib/date.ts` (lead).

**[Minor] The figure "1" on every balance row reads as a month count** - `AdminAlerts.tsx:424-426` (`figure: 1`); adm-home-1280 y 732 and 832 ("1" beside "Unpaid in 2 past months"). R4 offered "1 on both" or "no figure, header names single items apart"; the header already names balances apart ("3 balances to check and 17 more"). - Fix: no figure for `single` rows (empty cell, as the lead does), keep the group number as the count of items, and keep the header sentence as it is. Also drop the "Unpaid" badge from list rows (every row of this group is unpaid by definition; keep it on the lead). - `AdminAlerts.tsx`.

**[Minor] Lone words in the money lines** - "family" alone (adm-home-1280 y 881), "2026" alone (adm-home-390 y 437). - Fix: `whitespace-nowrap` around each "<Month> <year>" and around ", for the family" in `balanceDetail` / `owedPeriod`; `text-pretty` on the detail span. - `AdminAlerts.tsx`, `adminBalances.ts`.

**[Minor] The owing children are a bare name line** - Start here y 482, row lines: a name with no label. - Fix: "Owing: <names>" (or "Children with a balance: …") in both places and in `balanceSentence`. - `AdminAlerts.tsx`, `adminBalances.ts`.

**[Minor] The definition is a five-line paragraph before the first balance on a phone** - adm-home-390 y 650-760. - Fix: one line "Bills before November 2026, after every payment and a sibling's credit." with a "How this is worked out" disclosure holding the rest. - `AdminAlerts.tsx`.

**[Minor] Start here waits for the slowest read even when its row is known** - `LeadException.tsx:112` shows the skeleton while `d.loading` (balances OR alerts), though `chooseLead` already returns the first balance once balances answer. - Fix: show the skeleton only for `d.lead.state === "pending"` (or balances loading), not for alerts. - `LeadException.tsx`.

**[Minor] US-order date on the home** - `OverviewTab.tsx:57` `"dddd, MMMM D"` -> "MONDAY, NOVEMBER 30"; the rest of the admin writes "30 Nov 2026" / "Mon 30 Nov". - Fix: `"dddd D MMMM"`. - `OverviewTab.tsx`.

**[Minor] `calculate-payroll` now runs on every home arrival** - `useFinanceSummary.ts:63` via `OverviewStats`, since `WhenNear` was removed. - Fix (backend / lead): the home's Collected needs only the month's bills and payments; let `useFinanceSummary` take a `withPayroll` flag, off on the home. - lead.

**[Minor] The Overview contradicts the header for a child whose enrolment has an end date** - `StudentOverviewTab.tsx:143-214`: section "In class now" with an empty-state icon and "Every enrolment has an end date" while the header says "In 1 class now" and "Classes now: Movers Sparks" (adm-student-1280 y 397, 492, 797-880). - Fix: list "In class now" from `currentClassesOf(enrollments, todayIso)` (rows already read; the page already uses it for boards) with "Leaves on 5 Dec 2026" on a dated one; keep the open-ended read only for the class metadata. - `StudentOverviewTab.tsx`.

**[Minor] Profiles always go "Back to <directory>", even when opened from Home or a class** - `returnPath.ts:89-103` accepts only the directory; ClassDetail honours a `returnTo` history state from any page (`class/returnPath.ts`). - Fix: one rule for both: a `returnTo` state wins, then `from=`, then the plain directory; Start here and class rows pass `returnTo`. - `profile/returnPath.ts`, the three profile pages.

**[Minor] Child names go into the address on Students but are kept out of it on the class calendar** - `useDirectoryParams.ts` writes `q=<name>` and `from=` carries it; ADM-CLASSES decided "the child search stays off the address: no child's name in a URL". - Fix: the lead picks one rule and records it in the design contract; if names stay in URLs, say so in the privacy notes. - lead.

**[Minor] "Needs a decision" sits under the facts on a phone** - adm-student-390 y 816 (fold). - Fix: below `sm`, render `DecisionLine` before the facts row. - `ProfileHeader.tsx`.

**[Minor] "Reset filters" floats alone and centred on a phone** - adm-students-filtered-390 y 501. - Fix: put it beside "Filters" or inside the folded panel. - `FilterBar` / `StudentsPageFilters.tsx`.

**[Minor] Family facts read `new Date().toISOString()` (UTC month) and treat a failed hold read as "no hold"** - `FamilyDetail.tsx:94-95`; the Status column now depends on it. - Fix: `hanoiToday().slice(0,7)`; on an error other than the missing-column case, say "Sibling-discount holds could not be loaded". - `FamilyDetail.tsx`.

**[Minor] Class figures: two baselines, and "Lessons this month" counts cancelled and holiday rows** - adm-class-1280 y 595 / 608 (`ClassCalendarEnhanced.tsx:348-374`: the "Show" button's 44 px min height inside `items-baseline`); `monthStats.total = sessions.length` (`:186-189`). - Fix: `items-center` on the `dl` rows (or the button `h-auto` with a 44 px hit area by padding); count lessons not cancelled and not holiday, or label it "Lessons on the calendar". - `ClassCalendarEnhanced.tsx`.

**[Minor] Two "way back" recipes on sibling pages** - class: `TextLink` with a literal "← Back to Classes" in brass (`ClassDetail.tsx:117-121`); profiles: `BackLink` with an icon in ink-soft (`ProfileHeader.tsx:92-105`). - Fix: one `BackLink` in `aurelia/` used by both; sentence case decided once ("Back to classes" or "Back to Students"). - lead.

**[Minor] Calendar view change waits for the exit** - `PremiumCalendar.tsx:520` `AnimatePresence mode="wait"`. - Fix: no exit (or `popLayout`), enter fade only, `motionDur.hover`. - `PremiumCalendar.tsx`.

**[Minor, carried] Class tab strip cut on a phone with no cue** - adm-class-390 y 519 "Lead". `UnderlineTabs` now scrolls the selected tab in but has no edge fade (`SectionTabs` has one). - Fix: the same fade as `SectionTabs`. - `aurelia/UnderlineTabs.tsx` (lead).

**[Minor] Unlabelled numbers and split dates on the Schedule** - "09:00–10:30 · 2" in a week box (adm-schedule-past y 765; `TimeGridView.tsx:205`); "30 Nov – 6 / Dec" (390 y 517-545); "November / 2026" (adm-class-390 y 577-603). - Fix: "· 2 children" (or drop it; the label already says it); `whitespace-nowrap` per date half; the period label on its own row under the arrows on a phone. - `TimeGridView.tsx`, `PremiumCalendar.tsx`, `ClassCalendarEnhanced.tsx`.

**[Minor] Two filled buttons in "Next at the desk"** - adm-reception-1280 y 516, 587 (`ReceptionTab.tsx:255, 268`). - Fix: only the first row with a count gets `default`; the rest `outline`. - `ReceptionTab.tsx`.

**[Minor] "Decision date not recorded by an administrator"** - adm-requests-1280 y 655 (`EnrollmentRequestsManager.tsx:63-66`). - Fix: "Decided by an administrator; the date was not recorded". - `EnrollmentRequestsManager.tsx`.

**[Minor] The approvals list titled "Waiting" opens on a decided request; a name drawn as a badge** - adm-approvals-1280 y 833-888; `ApprovalInbox.tsx:113-117`. - Fix: waiting rows first, decided ones under "Decided" with their date; "by <name>" as plain text; "Done alone, please read". Add `pt-4` between the tab's intro line and its first heading. - `ApprovalInbox.tsx`, `AutomationTab.tsx`.

**[Minor, carried] Shell** - the Install row is still the browser's grey bar (all 1280 shots y 808, dark shot glows; `PWAInstallButton.tsx`); the current sidebar entry is never scrolled into view; crumb depth differs by routing; the top bar grows to two lines on the class Enrolments tab (adm-class-enrolments-1280 y 18/51) - keep the tab out of the crumb trail or let the crumb row scroll; the floating tools button covers "Manage" (adm-level-defence-1280 x 1200, y 842) and "Modify enrolment" (adm-class-enrolments-1280 y 827). - `Layout.tsx`, `breadcrumbs.ts`, `PWAInstallButton.tsx` (lead).

## 4. Earlier findings: status

| Finding | State | Evidence |
|---|---|---|
| R4 Major: overdue priced in the browser | **Fixed** | `admin_balances_to_check()` read as the admin, rows shown as returned, cap and unreadable rows said (`AdminAlerts.tsx:433-477`); new truth defect in its words (H1). |
| R4 Major 1: register link to the teacher page | **Fixed** | `TodayAgenda.tsx:278` `/schedule?session=`. |
| R4 Major 2: detail pages named "Detail" | **Fixed** | Layout gets the record's name (adm-student-1280 crumb, adm-student-390 top bar). |
| R4 Major 3: unbounded reads | **Mostly fixed** | balances server-side with a cap flag; marks paged; the alerts' enrolment read is still unpaged (small). |
| R4: admin lands on `/schedule` | **Fixed** | `Dashboard.tsx:20` `/admin`. |
| R4 minors: "·", ragged header, caveat, age order, rollover, initials, Admin `mode="wait"` | **Fixed** | separate lines; `text-balance max-w-[46ch]`; caveat gone; server order; day/month keys; `initialsOf` (adm-home "NL"); `Admin.tsx`. |
| R4 minor: one rule for one-item rows | **Fixed as asked, now a readability problem** | "1" on every balance (Minor above). |
| R4 minors: sidebar entry into view, Install bar, crumb depth, tab edge cue | **Not fixed / partly** | see the carried shell Minor. |
| R2 people 4 (student Overview repeats, photo button) | **Fixed** | one header, "Change photo" quiet; new Minor on "In class now". |
| R2 people 9, 11, 12, 14 | **Fixed** | `pb-24 sm:pb-16` on all three; exception-only status; family facts once; names in crumbs. |
| R2 classes 1-3, 5-7 | **Fixed** (earlier rounds, verified) | "N marked"; cancelled first; grown boxes and no `truncate` in `MonthView`; sticky gutter; hidden ticks said. |
| R2 Schedule "first screen is legend + empty morning" | **Not fixed in effect** | Major S1. |
| R2 sys-ops M5 (requests heading) | **Fixed** | the real page (`preview/visual-ux/EnrollmentRequestsPage.tsx` re-exports it); h1 visible. |
| R2 sys-ops m1 (Section squeezes its heading at 375) | **Not fixed** | `Section.tsx:42-60` unchanged. |
| R2 sys-ops m11 (date helpers) | **Not fixed, worse on Reception** | Major R2. |

## 5. Genuinely good: keep

- `chooseLead` (`home/leadChoice.ts`): the lead is the first VERIFIED row in a fixed order, held as a skeleton while a read that could outrank it runs, and the screen says which failed read it was chosen without (adm-home-legacy y 462-484). This is the right model for "lead with the most important verified exception".
- The balance states: failed is never "no balances" and never a total; a 1,000-row answer says "Not every balance may be listed"; a row without name or amount is counted, not dropped.
- `ProfileHeader` and `profileDecisions.ts`: one header for three records, decisions only from rows read, inactive records ask nothing, "Linked; the address could not be loaded".
- `returnPath.ts` / `useDirectoryParams.ts`: filtered directories round-trip, `from` refused unless it is the directory's own path.
- The class and Schedule history model: a lesson is a history entry only when this page opened it; a deep link closes by `replace`; Back from the lesson report reopens the sheet.
- Past lessons on the sunken surface with ink-soft text and a state icon, no opacity on text (adm-schedule-past).
- "Next at the desk" with honest counts and a failed-read sentence; approvals' refusals kept in the confirmation; feedback's "What happens next" by consent, EN/VI.

## 6. Could not judge

- Motion: reduced motion forced in every shot; all motion judged from code (Welcome, lead rule, profile arrival, tab fades, calendar cross-fade, DataReveal).
- Home below the first viewport: Collected, the four counts, Points, the Teaching and Front desk groups; the Today agenda's "Register not marked" row.
- Dialogs (create, confirm, approve, reject, sync, register sheet), the session drawer, the month and list views of the Schedule, the class Month view, Enrolment changes, the access-card tool: code only.
- Dark mode beyond the home; 768 / 1024 / 1440 widths; 200 % zoom; screen-reader output (names read from code).
- Whether live bills show the H1 pattern (needs a read of `invoices`; the arithmetic is from the migration's own SQL).
- Whether `useMotionLevel()` maps the OS reduced-motion request to "off" in every browser (C1's DataReveal risk is for normal-motion users).

## 7. What it would take to reach the bar

Home (95, every category 4+): H1 (server "unpaid since" or the line removed), H2 (a balance opens the bills), H3 (refetch on mount + invalidation) take Functional to 4-5 and Navigation to 5; the "1" figure, lone words, labelled children and the one-line definition take Visual and Hierarchy to 5; a payroll-free Collected keeps Performance at 4+. That is about 90; the last points are a full-page 375 / 1280 / 1440 light and dark capture showing the figures and Points clean, and measured contrast for the caption text.

Directories and profiles (90): P1 (actions below the title) and the phone action widths take Visual to 4; the Overview's "In class now" rule and decisions above facts on a phone take Hierarchy to 5; a one-user lookup instead of `listUsers` (backend) takes Performance to 4; one return-path rule.

Class workspace and Schedule (90): C1 (no scroll reveal), S1 (legend folded, a lesson in the first viewport on a phone and at 1280 x 900), P1 for the class title, the tab edge cue and split dates, `mode="wait"` removed. With those, Visual, Hierarchy, Animation and Responsive reach 4 (about 82); 90 needs the Schedule to open on "what needs me" (registers not marked first) and a phone capture of the month and list views.

Reception and system tools (90): R1 and R2, one primary in the desk list, menu labels equal to page titles, the approvals list split into waiting and decided, one house date helper; then captures of the Feedback and Screen tabs, the access-card flow and the approvals dialogs at 390.

Navigation (90): sidebar entry scrolled into view, the Install row drawn by the app, one crumb rule, a tab-strip edge cue, the top bar fixed at one line.
