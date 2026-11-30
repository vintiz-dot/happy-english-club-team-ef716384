# R6-FAMILY: independent review of the family portal after C2 FAM

Reviewer: independent, read-only; did not build this. Code read in the `aurelia-cont` worktree (HEAD `16398b7a` = `800907af` + docs). Round diff read with `git diff 87842e24^1 87842e24` (the C2 FAM merge: `Tuition.tsx`, `StudentLessonReports.tsx`, `FamilyDashboard.tsx`, `family/{childSelection,useFamilyRoster,ChildPageStates,SiblingLinks,useChildSwitched}.ts(x)`, `portrait/{AttendanceStrip,ChildPortrait}.tsx`, `ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `lib/copy/{family,familyTuition}.ts`) plus the lead's `bb75675c` (install control) and `4a3b7027` (tests). Also read: `useShellQueries.ts`, `FamilyNav.tsx`, `useAuth.tsx`, `StudentProfileContext.tsx`, `fx/Carry.tsx`, `fx/motion.ts` (levels), `App.tsx` (routes, lazy pages), `calculate-tuition/index.ts:340-400`, `_lib/register-holes.ts`, migration `20261113130000` (students policy), `scripts/familyDashboardBatch.test.ts`. Ran `node scripts/pgtest/family-child-switch.test.mjs`: **PASS 21 cases**. Nothing else was run.

Screenshots (made-up data, reduced motion forced; 390 shots are a phone frame, x 65-455; every capture is ONE viewport): `scratchpad/aurelia-cont-shots/r6/family/` fam-home-390, fam-home-1280, fam-home-dark-1280, fam-portrait-390, fam-tuition-390, fam-tuition-1280, fam-tuition-onechild-390, fam-tuition-otherlink-390, fam-tuition-rosterfail-390, fam-reports-390, fam-reports-1280; compared with `r5/family/`. **Motion judged from code, not seen.**

## 1. Verdicts

- Family home: 80/100 - NEEDS REFINEMENT (R5 80)
- The child's learning portrait: 84/100 - NEEDS REFINEMENT (R5 81)
- Family tuition statement: 85/100 - NEEDS REFINEMENT (R5 82)
- Class reports and the sibling switch: 81/100 - NEEDS REFINEMENT (R5 79; floor now met)
- Family navigation (switcher, picker, menu): 81/100 - NEEDS REFINEMENT (R5 81; category floor NOT met: Design consistency 3)

The round's central claim holds: on Tuition and a family's class reports a child's figures and reports are drawn only under that child's full name, from a roster that answered or from this login's last complete answer held in memory per user id (cleared on SIGNED_OUT, `ProfilePicker.tsx:85-87`); a link to an unlisted child is never fetched; both pages decide by the one rule; the header switcher steps aside where the page draws its own control. No path in the five interfaces shows another family's figures (calculate-tuition and the reports rpc are asked only for a roster-listed id; the home's `students` read is held by the `is_family_student` policy, `20261113130000:106`). It still reaches no bar: the statement now labels a lesson nobody marked "Present · Có mặt" in green while the home says the same lesson has no mark (Major 1, a claim the status file says was fixed), a left child's bill stays unreachable to the family that owes it (Major 2), and the carried shell items (Install element, English header titles, "Viewing:" beside the page's own control, PeriodPicker, the assistant button over figures) still sit on every family screen.

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Unchanged calm band and two-column body (fam-home-1280 y 298-880). The native `<install>` element is now on the header line but is an English grey slab, a light slab in dark (fam-home-dark-1280 x 1066-1168 y 16-52; `PWAInstallButton.tsx:80-85`). |
| Information hierarchy and usability | 15 | 4 | 12 | The header switcher row is gone on the phone, so the child's name rose from y 292 (R5) to y 245 (fam-home-390). Still no next lesson (R4 Minor 10). |
| Animation and interaction (from code) | 15 | 4 | 12 | Band Welcome once a day; opacity cross-fade at `motionDur.tab` (200 ms) after ANY switch now (`useChildSwitched`, `:581`, `:718-724`), none when Off (reduced motion locks Off). Nothing replays on refetch (panels keyed by child). |
| Functional completeness | 15 | 4 | 12 | Seed rule kept without downloading note text (database filter, `:280-291`, test asserts no `notes` select, `familyDashboardBatch.test.ts:312`). Tab ages appear only by chance (Minor 1); no `weekSentence` test; no next lesson. |
| Navigation and discoverability | 10 | 4 | 8 | Reports and tuition rows carry `?student=`; the Homework row still does not (`ChildPortrait.tsx:495`, lead). |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow, one child control on the phone. When ages do appear the tab row grows ~20 px and the band moves (fam-home-390 tabs y 128-166 vs fam-portrait-390 y 128-172). 3+ children at 375 not captured. |
| Accessibility | 7 | 4 | 5.6 | Polite "Showing {name}'s page" for every switch path now. Points dialog's PeriodPicker still 36 px English radios (`PeriodPicker.tsx:90`). |
| Performance (from code) | 5 | 4 | 4 | One more attendance request per load (the seed read), five per child on the fallback path; own `students` read beside the shell's cached roster. |
| Design consistency | 5 | 4 | 4 | Header title "Home" English only (fam-home-1280 y 20); inline vs stacked bilingual pairs ("Last 30 days · 30 ngày qua" vs stacked Points, fam-home-1280 y 545-715). |
| **Total** | | | **80.0** | Bar 95: not met. Floor met. |

### (2) The child's learning portrait (`portrait/ChildPortrait.tsx`, `AttendanceStrip.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Display name, lesson, practice well with brass edge (fam-home-1280 y 330-880). Attendance and aside rows below the fold: code only. |
| Information hierarchy and usability | 15 | 4 | 12 | Each part says its period; count before marks. |
| Animation and interaction (from code) | 15 | 4 | 12 | The name now has a target on the reports heading (`StudentLessonReports.tsx:162`). But "Back carries it home" (`:159-160`) is untrue, and the first carry may land on nothing (Minor 2). |
| Functional completeness | 15 | 5 | 15 | Unmarked held lessons are now dated ("The lesson on Thu 26 Nov has no mark from the teacher yet", up to three dates, then count + latest three; `AttendanceStrip.tsx:52-79`). Every count and caveat is literally true. |
| Navigation and discoverability | 10 | 4 | 8 | As the home (Homework row without the child). |
| Responsive behaviour | 8 | 4 | 6.4 | 44 px rows; PeriodPicker 36 px (carried). |
| Accessibility | 7 | 4 | 5.6 | Icon + tone + word on every mark, Absent red with its word; PeriodPicker English (carried). |
| Performance (from code) | 5 | 5 | 5 | Fetches nothing; dates ride on rows already read. |
| Design consistency | 5 | 4 | 4 | Eyebrow still outside `Section` (no slot, `aurelia/Section.tsx`); PeriodPicker English. |
| **Total** | | | **84.0** | Bar 95: not met. Floor met. |

### (3) Family tuition statement (`pages/Tuition.tsx` `ChildTuition`, `ChildPageStates.tsx`, `SiblingLinks.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The statement is still the app's best money page (fam-tuition-1280 y 558-815). At md+ the name is still said three times before the figure ("Viewing:" x 1124-1264 y 80-118, current link y 310-350, h1 y 460-505). Unconfirmed state reads "Tuition for November 2026 / Tuition" and the error title leaves "for" alone on a line (fam-tuition-rosterfail-390 y 155-262, y 372-397). |
| Information hierarchy and usability | 15 | 4 | 12 | First figure up 50 px at 390 (y 450-480, fam-tuition-390; R5 y 500-530). The month still appears three times (picker y 99, lead y 255, "Bill for November 2026"); the link note is 9 lines and pushes the figure to y 650 (fam-tuition-otherlink-390 y 368-535). |
| Animation and interaction (from code) | 15 | 5 | 15 | Nothing moves money; a switch changes the name at once, shows the skeleton, then the whole statement; the pressed link keeps focus (same element type and key, `SiblingLinks.tsx:69-90`); Back returns the child; a failed background re-read keeps the figures and says so with Retry (`:403-412`). |
| Functional completeness | 15 | 4 | 12 | R5 Major 1 fixed (`:205-208`, figures only with `childName`). But lesson lines call an unmarked lesson "Present" (Major 1) and a left child's bill cannot be opened (Major 2). |
| Navigation and discoverability | 10 | 5 | 10 | History steps for child, replace for month, bad month cleaned, one-child family sees no links (fam-tuition-onechild-390). |
| Responsive behaviour | 8 | 4 | 6.4 | The assistant button still covers the amount column mid-scroll (fam-tuition-otherlink-390 x 392-440 y 698-745 over "2.100.000 đ"). |
| Accessibility | 7 | 4 | 5.6 | Live region after a real switch, `aria-current`, bilingual skeleton and lesson words, `role="alert"` on the failure. The h1 is the bare name with no page context for a screen reader (`:267-278`), unlike reports (Minor 4). |
| Performance (from code) | 5 | 4 | 4 | Roster from the shell cache; held answer is one in-memory entry. |
| Design consistency | 5 | 4 | 4 | "Download Invoice" English (fam-tuition-390 y 735-780); two Retry-note recipes on one page (Minor 5); the lead is kept when no child is named, against `ChildHeading`'s own contract (Minor 3). |
| **Total** | | | **85.0** | Bar 90: not met. Floor met. |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Same anchor as Tuition now: sentence-case lead, serif name, reading column (fam-reports-1280 y 170-440). "Viewing:" still repeats the name at md+. |
| Information hierarchy and usability | 15 | 4 | 12 | Links, whose reports, the check sentence, then the first report at y 405 (fam-reports-390). |
| Animation and interaction (from code) | 15 | 4 | 12 | Keyed remount per child, report-shaped skeleton, focus kept on the links; carry target exists but is unproven on first visit and has no reverse (Minor 2). |
| Functional completeness | 15 | 4 | 12 | One rule with Tuition (`:63-72`), nothing read before the roster answers. A family login whose ROLE read failed still gets the stored child's reports under no name (Minor 6). |
| Navigation and discoverability | 10 | 4 | 8 | The review quiz opens a Homework page that names the child only through the header switcher (lead). |
| Responsive behaviour | 8 | 4 | 6.4 | Assistant button over "Achieved · Đã đạt" (fam-reports-390 x 392-440 y 698-745). |
| Accessibility | 7 | 5 | 7 | Name in the h1 with " · Daily class reports" for screen readers (`:166`), polite switch announcement, focus kept, labelled skeleton. |
| Performance (from code) | 5 | 4 | 4 | Shared cached roster; rpc only for a named child. |
| Design consistency | 5 | 4 | 4 | Same rule and heading as Tuition (R5's 3 lifted). The "choose a child" sentence still differs from Tuition's and its Vietnamese addresses a child ("Chọn một bạn nhỏ...", `student.ts:372`) on a parent's page (Minor 7). |
| **Total** | | | **81.4** | Bar 90: not met. Floor met. |

### (5) Family navigation (`ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `FamilyNav.tsx`, `Layout.tsx` family branch, `PWAInstallButton.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Bilingual bar and md row (fam-home-1280 y 70-127; fam-tuition-390 y 765-845). Native Install element: English, grey slab, light slab in dark. |
| Information hierarchy and usability | 15 | 4 | 12 | One child control per page on the phone (`drawsOwnChildControl`, `childSelection.ts:46-52`). At md+ "Viewing:" still sits beside the page's own links. |
| Animation and interaction (from code) | 15 | 4 | 12 | Colour transitions at hover duration; Radix menu and sheet. |
| Functional completeness | 15 | 4 | 12 | Picker no longer flashes over a link naming one of this login's children (`ProfilePicker.tsx:121-128`). The switcher still renders nothing when its roster read fails (`ProfileSwitcher.tsx:64-66`), so a page that relies on it (Homework, Schedule) is unnamed in that state (Minor 8). |
| Navigation and discoverability | 10 | 5 | 10 | Child named in the header on pages without their own control, in-page control where switching matters, Back works. |
| Responsive behaviour | 8 | 4 | 6.4 | Install control on the line now; the shell's floating assistant still covers content mid-scroll on two family pages. |
| Accessibility | 7 | 4 | 5.6 | Labelled trigger, word + tick for the current child; PeriodPicker carried. |
| Performance (from code) | 5 | 4 | 4 | FamilyNav keeps its own `family-nav-students` entry wrapping the same lookup. |
| Design consistency | 5 | 3 | 3 | Header titles "Home", "Tuition", "Class Reports" English only (fam-tuition-1280, fam-reports-1280 y 20), unchanged for three rounds; three child-control designs remain (dropdown, tabs without history, links with history). |
| **Total** | | | **81.0** | Bar 90: not met. Floor NOT met (Consistency 3). |

## 3. Verified in code

- **Whose record (the owner's check).** Tuition: `studentId = childName ? shownId : undefined` (`Tuition.tsx:205-208`), so calculate-tuition is never asked and nothing is drawn without a full name; `answerIsFor` still guards late answers (`:240`). Reports: the same for a family login (`StudentLessonReports.tsx:65-72`, `:150`). A failed roster with no held answer returns `unconfirmed` whatever was stored or linked (`childSelection.ts:94-107`); with a held answer, a link the answer does not list is `unconfirmed` too. The held answer lives under `["shell","students-confirmed",userId]`, memory only (no query persister in `src/`), `gcTime: Infinity`, removed by `clearShellCache` on SIGNED_OUT. fam-tuition-rosterfail-390 shows no amount, the reason and Try again.
- **Other families.** An unlisted id never reaches calculate-tuition or `get_lesson_reports_for_student` (both gated on the roster); the home's `students` read relies on RLS, which the `is_family_student` policy holds to the family's own children; fam-tuition-otherlink-390 shows only the family's own child and never the linked name.
- **Late answers / Back / focus.** Unchanged from R5 (verified) plus focus: every child is a `Link` with a stable `key` at a stable tree position in both pages, so the pressed link stays focused (`SiblingLinks.tsx:69-90`; lead's navigation test PASS, ledger checkpoint 6).
- **Money.** Every amount is calculate-tuition's field through `formatVND`; nothing added up; nothing animated; the refresh-failure note keeps the earlier answer and says so.
- **Seed rule without note text.** Register select `session_id, status, marked_by, sessions!inner(date, status)`; seeds found by a filtered second read selecting only which lesson (`FamilyDashboard.tsx:280-291`, `:352-363`). An empty-string note now counts as a mark (documented).

## 4. Findings (most severe first)

**[Major] 1. The statement calls a lesson nobody marked "Present · Có mặt" (green), while the home says the same lesson has no mark**
- Evidence: calculate-tuition lists a billed lesson with `status: l.mark ?? "Present"` and sets `unmarked` ONLY for a lesson with no attendance row at all (`calculate-tuition/index.ts:377`, `:393-396`; `_lib/register-holes.ts:5-8`: "seeding gives every enrolled child a Present placeholder", so a seeded lesson is not a hole). `lessonWord` turns "Present" into "No mark yet" only when `unmarked` is set and into "Scheduled" only when not held (`Tuition.tsx:69-78`), so a HELD lesson whose only row is the seed (or the 10 PM auto-fill) is drawn as `familyCopy["att.Present"]` with tone `success` (`:77-78`, `:592-595`). The home leaves exactly those rows out and says "The lesson on Thu 26 Nov has no mark from the teacher yet, so it is not counted here" (`FamilyDashboard.tsx:192-195`, `AttendanceStrip.tsx:68`). The code comment (`Tuition.tsx:59-63`) and `status/C2-FAM.md:21` ("a billed lesson the function sends as 'Present' because only the seed is there is never called attended") claim the opposite.
- Why it matters: two pages of one portal contradict each other about the same child and lesson, and the money page, the one a parent uses to question a charge, asserts attendance no teacher recorded. Brief: "Any ... label that the data does not support".
- Fix: presentation now: in `lessonWord`, a "Present" that is held and not `unmarked` reads "Held · Đã học" with tone `neutral` (the page cannot tell a teacher's Present from the seed), and Late / Absent / Excused stay as they are; correct the comment and the status line. Needs backend for the full answer: calculate-tuition adds `seeded: true` to a line whose row is Present with `marked_by` null and `notes` null (the home's rule), then the page prints "No mark yet · Chưa điểm danh" for it and "Present" only for a person's mark; mirror in `tuition-pricing` tests. Files: `src/pages/Tuition.tsx`, `src/lib/copy/familyTuition.ts`; backend `supabase/functions/calculate-tuition/index.ts`.

**[Major] 2. A child who has left cannot have their bill opened by the family, whatever it holds** (R5 Minor 1, raised)
- Evidence: the only roster a family page trusts lists `is_active = true` children (`useShellQueries.ts:59`, `:68`; the home too, `FamilyDashboard.tsx:440`). C2 changed only the sentence ("The link you opened is for a child this page cannot show ... For a child who has left, the school office can help", fam-tuition-otherlink-390 y 368-535). AGENTS.md "Who is in a month's lists": `students.is_active` decides nothing; "a bill with money on it is never hidden".
- Why it matters: a parent asked to settle a left child's last month has no way to see that statement in the app; two rounds have now carried it.
- Fix (lead, shell): give family pages a roster of the family's children who are active OR have an enrolment covering a month the Tuition picker offers OR a bill with a charge or payment (`billShownInMonth`); mark a left child in `SiblingLinks` with "Left the school · Đã nghỉ học" under the name; Tuition opens them, the home and reports keep active children only. Files: `src/hooks/useShellQueries.ts` (or a Tuition-only roster read), `src/components/family/SiblingLinks.tsx`, `src/lib/copy/family.ts`; add the case to `family-child-switch.test.mjs`.

**[Minor] 1. The home tabs show the age only by chance, and the row jumps when it appears**
- Evidence: `dobOf` reads the shell roster with `queryClient.getQueryData` during render (`FamilyDashboard.tsx:562-575`, `:701`), which subscribes to nothing. fam-home-390 and fam-home-1280 show names alone, fam-portrait-390 shows "Age 7 · 7 tuổi" under each; the tab row is ~20 px taller there. The ages then appear on whatever next re-render happens (often the switch itself), moving the band under the parent's thumb.
- Fix: subscribe: `const shell = useQuery({ ...shellStudentsQuery(user?.id ?? ""), enabled: !!user?.id })` and read `shell.data?.students`, or take `kids` from `useFamilyRoster()`; reserve the second line (`min-h` on the label) when the roster is known to hold dates. File: `src/pages/FamilyDashboard.tsx`.

**[Minor] 2. The carry: "Back carries it home" is not true, and the first carry may land on nothing**
- Evidence: only `useCarryNavigate` starts a view transition (`fx/Carry.tsx:59-75`); browser Back is a plain popstate, and the portrait's name has `viewTransitionName` only while `carrying` is true (`ChildPortrait.tsx:374`), so nothing carries home (`StudentLessonReports.tsx:159-160` says it does). The reports page is lazy (`App.tsx:89`) and Carry waits at most 300 ms for the new page (`Carry.tsx:44-55`); on a cold chunk the snapshot is the old page and the name moves nowhere. Motion judged from code.
- Fix: correct the comment; warm the chunk from the portrait (`useEffect(() => { void import("@/pages/StudentLessonReports"); }, [])` or on pointer-enter of the reports row) so the first carry lands. A reverse carry needs Carry to wrap POP navigations (lead); otherwise do not claim it. Files: `src/pages/StudentLessonReports.tsx`, `src/components/family/portrait/ChildPortrait.tsx`.

**[Minor] 3. Tuition's unconfirmed state says "Tuition" twice, and the error title orphans a word**
- Evidence: fam-tuition-rosterfail-390 y 155-262: "Tuition for November 2026 / Học phí tháng 11/2026" then the h1 "Tuition / Học phí"; `ChildHeading` documents the lead as "left out when the title already says it (no child named)" (`ChildPageStates.tsx:28-31`) and reports does that (`StudentLessonReports.tsx:182`), Tuition always passes it (`Tuition.tsx:268`). Title "We could not check which child this page is for" leaves "for" alone (y 372-397).
- Fix: pass `lead` only when `childName` or `choice.kind === "waiting"`; `text-balance` on the ErrorState title (or in `ChildUnconfirmed`). Files: `src/pages/Tuition.tsx`, `src/components/family/ChildPageStates.tsx`.

**[Minor] 4. Tuition's h1 is the bare name for a screen reader**
- Evidence: `Tuition.tsx:267-278` (title = `childName`); reports adds `<span className="sr-only"> · Daily class reports</span>` (`StudentLessonReports.tsx:166`); the browser tab says "Tuition · Happy English Club" for every child, so two open tabs read the same.
- Fix: append `<span className="sr-only"> · {fill(tuition.forMonth.en, {month})}</span>` in the h1; optionally pass the child's given name into the page title. File: `src/pages/Tuition.tsx`.

**[Minor] 5. Two recipes for the same "could not read again, Retry" note on one page**
- Evidence: `RosterFailedNote` hand-rolls a button with copied Button classes (`ChildPageStates.tsx:92-115`); the refresh note right below uses `Button variant="outline"` (`Tuition.tsx:403-412`); both are the same warn box. A parent can see both at once when the roster and the statement re-read fail.
- Fix: one `RetryNote({ children, onRetry, retrying })` in `ChildPageStates.tsx` using the shared `Button`, used by both. Files: `src/components/family/ChildPageStates.tsx`, `src/pages/Tuition.tsx`.

**[Minor] 6. A family login whose role read failed still sees the stored child's reports with no name**
- Evidence: `fetchRole` ignores the error and returns null (`useAuth.tsx:22-35`), with `loading` false; the reports page then takes the non-family branch and renders `LessonReports` for `named ?? selected` under "Daily class reports" (`StudentLessonReports.tsx:61`, `:104-116`). No cross-family leak (the rpc asks `can_view_student`), but it is R5 Major 1's state through another door.
- Fix: run the family branch for `role === "family" || (!authLoading && role === null)` (resolveChild works for a child's own login too, its roster is its own record), keeping the plain branch for `student`, `teacher`, `admin`. File: `src/pages/StudentLessonReports.tsx`.

**[Minor] 7. "Choose a child" is said two ways on the two pages built to be one**
- Evidence: Tuition "Choose a child from the names above. / Vui lòng chọn tên con ở phía trên." (`familyTuition.ts:16`); reports "Choose a child at the top of the page to read their class reports. / Chọn một bạn nhỏ ở đầu trang để đọc báo cáo lớp của bạn ấy." (`student.ts:372`, used in the family branch `StudentLessonReports.tsx:147`), whose Vietnamese addresses a child.
- Fix: a family key `child.chooseAbove` ("Choose a child from the names above." / "Vui lòng chọn tên con ở phía trên.") in `family.ts`, used by both pages' `none` state. Files: `src/lib/copy/family.ts`, `src/pages/StudentLessonReports.tsx`, `src/pages/Tuition.tsx`.

**[Minor] 8. Carried shell items (lead; not C2 FAM's files)**
- "Viewing: {name}" still beside the page's own control on Tuition and reports at md+ (fam-tuition-1280, fam-reports-1280 x 1124-1264 y 80-118): step aside where `drawsOwnChildControl(pathname, role)` (`FamilyNav.tsx:170`).
- `ProfileSwitcher` returns null when its roster read fails (`:64-66`), so Homework and Schedule show the stored child with no name in that state: show a compact "Children could not be loaded · Try again" in its place.
- Native `<install>` element: English, a grey slab, a light slab in dark (fam-home-dark-1280 x 1066-1168 y 16-52; `PWAInstallButton.tsx:80-85`).
- Header titles "Home", "Tuition", "Class Reports" without Vietnamese.
- `PeriodPicker` 36 px English radios (`PeriodPicker.tsx:34-38`, `:90`).
- The floating assistant covers figures and chips mid-scroll (fam-tuition-otherlink-390, fam-reports-390 x 392-440 y 698-745): give family pages a right gutter for it below `sm`, or dock it in the More sheet.
- "Download Invoice" English only (`InvoiceDownloadButton.tsx:89`).

**[Minor] 9. Smaller points**
- The link note is nine lines at 390 and pushes the figure below y 600 (fam-tuition-otherlink-390 y 368-535); its last sentence only concerns a child who left. Keep the first two sentences; put the office sentence behind a `details` "Why?" line.
- A foreign `?student=` stays in the address after the page shows its own child (`Tuition.tsx:217-235`), so refresh and a copied link carry the other id and the note; replace it with the shown child, as the bad month is replaced.
- A cold first load still moves the name down when the links arrive (the placeholder needs a held answer, `Tuition.tsx:260`), as the status file says.
- The seed read adds one request per home load and one per child on the fallback path; acceptable, noted.
- No `scripts/familyWeekSentence.test.ts` (R4 Minor 6); no next lesson (R4 Minor 10); class-notes policy (fixture note on Châu's portrait praises "Khôi", fam-home-390 y 678-760; owner).

## 5. R5 finding -> state

| R5 finding | State | Evidence |
|---|---|---|
| Major 1 roster fails -> unnamed money / reports | Fixed on Tuition and a family's reports | `Tuition.tsx:205-208`; `StudentLessonReports.tsx:65-72`; fam-tuition-rosterfail-390; test PASS. Residual door: role read failure (R6 Minor 6); Homework / Schedule via the switcher (R6 Minor 8) |
| Minor 1 "not on this account" untrue for a left child | Copy fixed; the bill is still unreachable | `family.ts:218-219`; raised to R6 Major 2 |
| Minor 2 reports' own rule | Fixed | `StudentLessonReports.tsx:63-72`, same `resolveChild` as Tuition |
| Minor 3 two or three child controls | Partly | Header switcher steps aside (`ProfileSwitcher.tsx:76-78`; fam-home-390, fam-tuition-390, fam-reports-390); "Viewing:" stays at md+; home ages unreliable (R6 Minor 1) |
| Minor 4 sibling link drops focus | Fixed (code; lead's navigation test PASS) | `SiblingLinks.tsx:69-90` |
| Minor 5 unmarked lessons undated | Fixed (code; below the fold, not seen) | `AttendanceStrip.tsx:52-79`, `family.ts:244-246` |
| Minor 6 header switch on the home not announced / faded | Fixed (code) | `FamilyDashboard.tsx:581`; `useChildSwitched.ts:12-22` |
| Minor 7 carry has no target | Fixed one way; reverse claim false, first carry unproven | R6 Minor 2 |
| Minor 8 zero children on Tuition | Fixed | `Tuition.tsx:317-331` |
| Minor 8 month later than allowed left in the address | Fixed | `Tuition.tsx:221-235` |
| Minor 8 links jump on a cold load | Partly (only with a held answer) | `Tuition.tsx:260-264` |
| Minor 8 English-only bits | Mostly: skeleton and lesson words bilingual; "Download Invoice" open | `Tuition.tsx:352-355`, `:592-595`; fam-tuition-390 y 735-780 |
| Minor 8 picker flash over a shared link | Fixed (code) | `ProfilePicker.tsx:121-128` |
| Minor 9 Install element | Partly (on the line; still native, English, slab in dark) | `bb75675c`; fam-home-dark-1280 |
| Minor 9 header titles English | Open | fam-tuition-1280 y 20 |
| Minor 9 PeriodPicker | Open | `PeriodPicker.tsx:90` |
| Minor 9 class-notes policy | Open (owner) | fam-home-390 y 678-760 (fixture) |
| Minor 9 weekSentence test, next lesson | Open | no test file |
| Minor 9 failed background refetch silent | Fixed | `Tuition.tsx:403-412` |
| R2 Minor 13 assistant button over figures mid-scroll | Open | fam-tuition-otherlink-390, fam-reports-390 |

## 6. What is genuinely good and must not be lost

- "Named or nothing": `resolveChild` + `rosterView` refuse to show a child the page cannot name, and the held answer is per user, in memory, cleared on sign-out. The pure suite holds every case (21 PASS, run here).
- One rule and one heading for Tuition and reports; the header switcher steps aside where the page draws its own control, so the phone's first screen has one child control.
- Focus kept through a switch by keeping element type and key stable; history semantics (child = step, month = replace) intact.
- The seed rule now runs without one byte of teacher note text reaching a parent's browser, and the unmarked lessons are dated.
- Money discipline unchanged: every figure the function's, `payable` "unavailable" rather than added up, a failed re-read keeps the old figures and says so.
- One arrival motion on the home, a cross-fade only after a real switch, nothing animating money, everything still under Off and reduced motion.

## 7. Could not judge

- Anything below the first viewport (attendance part with the dated line, aside rows, the lesson list where Major 1 shows, report bodies, the picker, the More sheet).
- Motion: from code only; whether the first carry lands depends on chunk timing.
- Dark mode of Tuition and reports (no capture); three or more children at 375; `&alike=1`, `&long=1`, `&roster=failafter`, `&link=left` renders.
- Focus retention and Back: from code and the lead's test, not watched.
- Live data: how many held lessons carry only the seed or the 10 PM fill (the size of Major 1); live column grants on `attendance.notes` (the seed filter needs SELECT on it).
- Vietnamese quality: every new key is `draft: true`.

## 8. What it would take to reach the bars

- Tuition (90): Major 1 (lesson words) and Major 2 (left child's bill) lift Functional to 5; Minors 3-5 and the shell's "Viewing:" / assistant overlap lift Visual, Hierarchy, Accessibility and Responsive; "Download Invoice" bilingual for Consistency 5.
- Reports (90): Minors 2, 6, 7, the shell's "Viewing:" and the assistant overlap; the quiz's Homework page naming the child.
- Navigation (90): header titles bilingual and "Viewing:" stepping aside (Consistency 3 -> 4+), the Install element replaced by a styled bilingual control (Visual 5), the switcher's failed state (Minor 8).
- Home and portrait (95): the above plus Minor 1 (reactive ages), a next-lesson line (needs a read), the weekSentence test, the `Section` eyebrow slot and one bilingual placement, PeriodPicker at 44 px with Vietnamese, and a carry that is proven to land.
