Where I am / next step: all five items written and committed on `aurelia/c1-fam` (base `1b4b1451`), code review (medium) run and its findings fixed, `node scripts/pgtest/family-child-switch.test.mjs` passes (15 cases). Next: the lead type-checks, runs `bun test scripts/familyDashboardBatch.test.ts` (updated, not run here) and `node scripts/pgtest/family-learning-navigation.test.mjs`, then renders the journeys below. Nothing was type-checked, built or rendered here (shared machine).

# C1 FAM: the family portal anchored to a named child

Bars: family home 95 (R4 80), learning portrait 95 (79), tuition statement 90 (86).

## 1. What changed and why

| Item | Change | Why | Files |
|---|---|---|---|
| 1 Tuition | The child is in the address (`?student=<id>`, the reports' name). `childSelection.resolveChild` decides against THIS login's roster (the shell's cached `shellStudentsQuery`): a roster child named in the address wins; another family's child (or a junk id) is never shown, the selected (or only) child is, with "The link you opened names a child who is not on this account..."; before the roster answers nothing is shown (name placeholder + statement skeleton); roster failed + address naming another child = "We could not check which child this link is for" + Try again. | Back, refresh and a shared link opened whoever was selected (`Tuition.tsx:38, 105` on main) | `src/pages/Tuition.tsx`, `src/components/family/childSelection.ts` |
| 1 | The selection follows the child on screen through the context's own `setStudentId` (same `selected_student_id` key, same meaning); a page opened without `?student=` gets it once a child is shown (replace), so the header switcher swaps it and Back returns to the child before. | Back/refresh restore the child | `Tuition.tsx` |
| 1 | Late-answer guard: `useStudentMonthFinance` was already keyed `['student-month-finance', studentId, month]` (confirmed); the statement is now drawn only from `answerIsFor(data, studentId, month)`. While the next child's answer is pending the new child's name is already the heading and the statement is a skeleton; then it is drawn whole. | "a late answer for the previous child never paints" | `Tuition.tsx`, `childSelection.ts` |
| 1 | Sibling links under the month control (full name, age, `aria-current`, brass rule): a Link that changes only `?student=` (a history step). One-child family: none. | switch siblings in tuition, no switcher noise for one child | `src/components/family/SiblingLinks.tsx` |
| 1 | Month in the address for the family view too (`?month=YYYY-MM`, the admin view's name; this month when absent or later than the picker allows), replace on change. | refresh keeps the month the parent was reading | `Tuition.tsx` |
| 1 | The family view is its own component, so its hooks are no longer called after the admin/teacher early returns (they were, a hooks-order bug). Admin and teacher views: same code, moved into `AdminTuition` unchanged. | correctness | `Tuition.tsx` |
| 2 Reports | For a family login the heading is the open child's FULL NAME (never cut; "Daily class reports · Báo cáo buổi học hằng ngày" as the eyebrow, and in the heading for a screen reader); a placeholder bar holds it until the roster answers; sibling links above; `LessonReports` stays keyed by the child and now loads as report-shaped skeletons (date, title, chip, two summary lines x3), so identity first, skeleton, then that child's reports together. The child's own login: unchanged. | Motion s.6 Family Learning Portrait; brief s.1 "switch children from Class Reports" | `src/pages/StudentLessonReports.tsx`, `src/components/student/LessonReports.tsx` |
| 2 | A family login that opens the reports from the menu (no `?student=`) gets the selected child in the address (replace) once the roster confirms it, so Back after a switch returns to the child before. Confirmed in code: open a quiz (`/student/assignments?homework=`), Back returns to `?student=<same child>`; a URL child different from the selection is selected only from the roster (existing rule kept). | Back, refresh, quiz and return | `StudentLessonReports.tsx` |
| 3 Home, Minor 3 | The register's select names `marked_by` and `notes` (both `attendance.Row` columns; same tables, filters, limits). A held lesson's row that is Present with nobody's mark and NO note (the untouched seed) is not counted as attended; the register says "1 held lesson has no mark from the teacher yet, so it is not counted here." A system Present WITH a reason (evidence of attendance, the proof guard, repair) stays a mark. The note is read only to tell them apart and never leaves `fetchChildren`. | "Châu attended" could rest on an untouched seed | `src/pages/FamilyDashboard.tsx` (fetchChildren region), `portrait/AttendanceStrip.tsx`, `portrait/ChildPortrait.tsx` |
| 3, Part | The portrait's local `Part` is now a thin adapter over the Aurelia `Section` (heading, description, hairline from the primitive); the lesson keeps its "From the classroom" eyebrow above the Section (no eyebrow slot in the primitive: Needs the lead). Ladder: lesson `lg`, attendance and aside `md`. | R4 design consistency | `ChildPortrait.tsx` |
| 3, periods | Attendance says its period under the heading ("Last 30 days · 30 ngày qua"); points already "Every point earned, all classes"; the tuition row now reads "Tuition for November 2026 / Học phí tháng 11/2026 · Open to see Khôi's amount for November 2026." and opens `/tuition?student=<this child>`. | "attendance, progress and tuition with periods" | `ChildPortrait.tsx`, `lib/copy/family.ts` |
| 3, Minor 10 | No next-lesson line: the home reads no future lesson (only Held lessons up to today and approved notes), so it says nothing. | "if none, say nothing" | - |
| 3, a11y | After a tab switch the new child is said once (polite live region). Same on tuition and reports, only after a real switch (`useChildSwitched`), never on first load or a month change. | R4 "Accessibility -> 5" | `FamilyDashboard.tsx`, `src/components/family/useChildSwitched.ts` |
| 4 Switcher | On the reports and tuition pages (only those, `CHILD_ADDRESSED_PATHS`) the header switch keeps the page and swaps `?student=` as a new history step (was: replace, reports only); address first, then selection. The age ("Age 10 · 10 tuổi", from the roster's date of birth; the date itself never shown) under each name in the menu; Vietnamese under the "Choose a child" fallback. | siblings whose names start alike; Back after a switch | `src/components/ProfileSwitcher.tsx` |
| 4 Picker | The initial is the given name's (R4 Minor 8: "L" for every Lê child); the age under each full name; on a child-addressed page the chosen child is also written to `?student=` (replace). | same | `src/components/ProfilePicker.tsx` |
| tests | New pure suite `scripts/pgtest/family-child-switch.test.mjs` (15 cases: roster wins, other family never shown, one child, pending, failed, address rewrite, late-answer guard, month, age, child-addressed pages). `scripts/familyDashboardBatch.test.ts` updated: marks are a person's by default; a case for the seed (not counted, counted apart, both paths), the evidence-marked Present (counted), the note never leaves fetchChildren, and `marked_by` / `notes` in the select. | | |
| preview | `preview/visual-ux/screens/family.ts` (already registered): `family-tuition` variants, new `family-reports` and `family-portrait` screens (made-up names only). | e2e fixtures | |

Strings added (all `draft: true`): family.ts `child.age`, `child.switch`, `link.notThisAccount`, `link.unconfirmed`, `link.unconfirmedBody`, `link.loadingChild`, `reports.showing`, `home.showing`, `att.unmarked`, `att.unmarkedOne`, `needs.tuitionMonth`, `needs.tuitionMonthNote`; familyTuition.ts `tuition.showing`.

## 2. Reads and writes (before -> after)

- `attendance` select on the home (both paths): `status, sessions!inner(date, status)` -> `status, marked_by, notes, sessions!inner(date, status)`. Same filters (`sessions.date` window, `sessions.status = Held`), same limits; `registerRows` keeps date and status only.
- Tuition: the shell roster was peeked at with `skipToken` (no request); it is now `useQuery(shellStudentsQuery(user.id))`, the same key and query ProfileSwitcher / ProfilePicker / the reports page already run (cached 30 s, one shared request).
- Reports: the same roster query is enabled for every family login (was: only when the address named a child other than the selected one).
- `calculate-tuition` (useStudentMonthFinance), the reports rpc, every write, rpc, edge-function call and permission check: unchanged. No storage key added; `selected_student_id` written only through `setStudentId`, as before.
- URL: `/tuition` gains `?student=` and (family view) `?month=`; `/student/lesson-reports` gains `?student=` for a family login arriving without it. Old URLs keep working.

## 3. Preview: exact URLs, clicks, expected (port 8091, `visual-ux-preview`)

Ages below are on 30 Nov 2026 (Lê Minh Khôi born 2016-04-12 = 10, Lê Bảo Châu 2019-09-30 = 7, Lê Minh Khang 2014-02-03 = 12). Check at 390 and 1280 px, and with reduced motion: nothing animates here except the home's existing tab cross-fade.

Tuition (`?screen=family-tuition`, main.tsx selects Khôi):
1. `http://localhost:8091/?screen=family-tuition` -> address becomes `/tuition?screen=family-tuition&student=kid-khoi` (no new history step). Links "Lê Minh Khôi / Age 10" (current, brass rule) and "Lê Bảo Châu / Age 7"; h1 "Lê Minh Khôi"; "To pay now 2.100.000 ₫", Unpaid; lessons of Movers Comets.
2. Click "Lê Bảo Châu" -> `&student=kid-chau`; h1 "Lê Bảo Châu"; "Nothing to pay now", Settled, Sibling discount (5%) -105.000 ₫, "Received with thanks"; header switcher reads Lê Bảo Châu. Back -> Khôi's statement and heading, switcher Khôi. Refresh -> still Khôi. Forward -> Châu.
3. Same via the header switcher (Châu): the page stays on Tuition, `?student=` swapped, Back returns to Khôi.
4. `&slow=first` -> Khôi's name at once, statement skeleton for 4 s. Within 4 s click "Lê Bảo Châu": Châu's statement appears; after the 4 s mark the screen is still Châu (Khôi's due answer never paints). Back -> Khôi's statement at once (its answer is now cached).
5. `&link=other` -> address `student=kid-other-family`; h1 "Lê Minh Khôi" with the note "The link you opened names a child who is not on this account, so that child is not shown."; "Trần Gia Bảo" appears nowhere and calculate-tuition is never asked for `kid-other-family` (console log of the fake).
6. `&kids=1` -> no sibling links, no header switcher; h1 Lê Minh Khôi.
7. `&alike=1` -> "Lê Minh Khôi / Age 10" and "Lê Minh Khang / Age 12" (links, switcher menu). `&long=1` -> "Lê Nguyễn Hoàng Phương Quỳnh Trâm Anh" wraps at 390, never cut.
8. `&roster=pending` -> h1 placeholder bar, statement skeleton ("Finding which child this page is for"), no figure. `&roster=fail&student=kid-chau` -> "We could not check which child this link is for" + Try again; `&roster=fail` alone -> Khôi's statement under the heading "Tuition".
9. Change the month -> `&month=2026-10` (replace); refresh keeps October; a sibling switch keeps the month. `&state=error` -> "The bill for November 2026 could not be loaded" + Try again (never "nothing owed").

Reports (`?screen=family-reports`, no stored child):
1. `http://localhost:8091/?screen=family-reports` -> `/student/lesson-reports?...&student=kid-khoi`; eyebrow "DAILY CLASS REPORTS · Báo cáo buổi học hằng ngày", h1 "Lê Minh Khôi"; reports "Weather words" (open, Present, Review quiz) and "Telling the time" (Late).
2. Click "Lê Bảo Châu" (or the switcher) -> h1 "Lê Bảo Châu" first, report skeleton while read, then "Animals on the farm" with its own Review quiz. Open Review quiz -> `/student/assignments?homework=hw-quiz-chau`, "Review quiz: farm animals" opens. Back -> Châu's reports (h1 Lê Bảo Châu). Back -> Khôi's. Refresh at each step -> same child as the address.
3. `&state=loading` -> name shown (the roster answers), reports as three report-shaped skeletons. `&roster=pending` -> name placeholder bar and the skeletons. `&student=kid-other-family` -> "The student in this link is unavailable on this account." under the heading "Daily class reports".

Home (`?screen=family-portrait`, no stored child: the home selects Khôi):
1. Khôi: Attendance "Last 30 days · 30 ngày qua", "4 of 5 marked lessons attended (present or late).", "1 held lesson has no mark from the teacher yet, so it is not counted here."; the strip never shows the seed or today's scheduled lesson. Tuition row "Tuition for November 2026 / Học phí tháng 11/2026", "Open to see Khôi's amount for November 2026." -> `/tuition?student=kid-khoi`.
2. Tab "Lê Bảo Châu" -> "3 of 3 marked lessons attended" (the evidence-marked Present counts) + "1 held lesson has no mark from the teacher yet"; a screen reader hears "Showing Lê Bảo Châu's page" once. `&kids=1`: no tabs. The existing `?screen=family` is unchanged (its rows carry no `marked_by`, so they keep their old meaning).

## 4. Needs the lead

- Run: `node scripts/pgtest/run.mjs` (app typecheck), `bun test scripts/familyDashboardBatch.test.ts`, `node scripts/pgtest/family-learning-navigation.test.mjs` (its `@/components/aurelia` mock still covers every name the reports page imports; the new imports resolve to real files). Add `family-child-switch.test.mjs` to `scripts/pgtest/run.mjs`.
- Proposed additions to `scripts/pgtest/family-learning-navigation.test.mjs` (shared, not edited): after `click(find('[role="menuitem"]', "Minh"))` and its `until`, add `await React.act(async () => router.navigate(-1)); await until(() => new URLSearchParams(router.state.location.search).get("student") === anna.id && find("a", "Review quiz")?.getAttribute("href")?.includes(quiz.get(anna.id)), "Back should reopen Anna's reports"); assert.equal(selected(), anna.id); assert.ok(document.querySelector("h1").textContent.includes("Anna"));` then `router.navigate(1)` back to Minh before the quiz step; and a menu arrival: `router.navigate("/student/lesson-reports")` with Anna selected -> `until(() => new URLSearchParams(router.state.location.search).get("student") === anna.id)`.
- `docs/project-aurelia/PREVIEW_SCREENS.md`: add `family-reports`, `family-portrait` and the `family-tuition` parameters (header of `screens/family.ts`).
- Aurelia `Section`: an `eyebrow` slot; then the portrait's wrapper for "From the classroom" goes.
- Shell (Layout / FamilyNav / PWAInstallButton): the header titles "Tuition", "Class Reports", "Home" have no Vietnamese; the Install control; the floating assistant button covers the last tuition amount at 375 (R2-FINANCE Minor 13).
- `leaderboard/PeriodPicker.tsx`: bilingual labels, 44 px radios (R4 Minor 8).
- `scripts/familyWeekSentence.test.ts` (R4 Minor 6): one case per `weekSentence` branch.
- Homework builder (`StudentAssignments.tsx`): to finish "switch during homework", read `?student=` like the reports page, show the child's name as the heading, and add `"/student/assignments"` to `CHILD_ADDRESSED_PATHS` in `src/components/family/childSelection.ts` (one line) once it does.

## 5. Needs backend / owner

- Live check of the new attendance rule (read-only SQL): `select count(*) filter (where a.notes is null) as seeds, count(*) filter (where a.notes is not null) as with_note from attendance a join sessions s on s.id = a.session_id where s.status = 'Held' and a.status = 'Present' and a.marked_by is null and s.date >= current_date - 30;` Seeds now read "no mark from the teacher yet"; the 10 PM auto-mark's Present (no note) reads the same way. Owner: should a system Present without a reason count as attended for families?
- A child who has LEFT (`students.is_active = false`) with an open balance cannot be opened on the family Tuition: the shell roster (`useShellQueries`) lists active children only. Pre-existing (the picker already cleared such a selection), but AGENTS.md says `is_active` decides nothing for a month's lists; including them needs a roster change (not this unit's file).
- Next lesson on the home (R4 Minor 10): needs a read of the child's next Scheduled lesson of a current enrolment (the sessions policy allows it for open enrolments); not added (no new read in this unit).
- Carried policies: class notes readable by every family of the class (date condition); a family cannot read lessons of an ended enrolment (the register's "may be short" caveat stays until then).

## 6. Not finished / not judged

- Not type-checked, not rendered, `familyDashboardBatch.test.ts` not run (bun), the navigation test not run (needs node_modules).
- No new motion: the statement and the reports swap from skeleton to content at once (money is never animated; the existing home cross-fade is unchanged). A data reveal for the portrait on a switch was left out on purpose (it would re-run on every switch).
- Vietnamese drafts need a reader (all keys `draft: true`).
