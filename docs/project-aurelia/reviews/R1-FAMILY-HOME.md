# R1-FAMILY-HOME: independent review of "The Learning Portrait" (FAM-HOME + T11 family navigation)

Reviewer: independent, read-only. Code read on `aurelia/fin-tuition` (contains `aurelia/fam-home` 679c67a4 and `aurelia/navigation` 8bdab645). Screenshots: `scratchpad/aurelia/review/c1/family-home-*.png`, baseline `docs/project-aurelia/screenshots/before/family-1280.png`. Schema and policies checked with three read-only `information_schema` / `pg_policies` / `pg_get_functiondef` queries against the live project (no data rows read). Motion judged from code, not seen.

## 1. Verdicts

- Family home: 57/100 - NEEDS REFINEMENT
- The child's learning portrait: 59/100 - NEEDS REFINEMENT
- Family navigation: 75/100 - NEEDS REFINEMENT

## 2. Scores

### Family home (`src/pages/FamilyDashboard.tsx`, NeedsYouCard, FamilyAssistant)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Calm type and paper, but a generic family headline plus a full-width tuition card fill the top third (family-home-1280.png y 140-505) before any child appears. |
| Information hierarchy | 15 | 2 | 6 | On a 375 px phone the first screen is greeting, headline, description, tuition link and the tabs; "how is my child doing" starts below the fold (family-home-375.png). |
| Animation (from code) | 15 | 4 | 12 | Welcome once a day, tab cross-fade opacity only and off at motion "off" (`FamilyDashboard.tsx:416-420`); nothing replays on refetch. |
| Functional completeness | 15 | 1 | 3 | The attendance read selects a column that does not exist live, so every child's register shows an error in production (Blocker 1); the screenshots only work because the fixture invented the column. |
| Navigation and discoverability | 10 | 4 | 8 | The nav row and bar reach every working family page; two assistant entry points on one page (floating bubble and in-page button). |
| Responsive behaviour | 8 | 3 | 4.8 | Single column works, no overflow; orphan "in" in the homework link at 375; aside drops to the very bottom on a phone. |
| Accessibility | 7 | 4 | 5.6 | Heading order h1 > h2 child > h3 parts; aria-expanded/controls on the disclosures; several visible controls English-only. |
| Performance | 5 | 3 | 3 | Reads batched well; but `PointsHistoryDialog` (recharts) is imported statically into the home bundle though it opens on demand. |
| Design consistency | 5 | 3 | 3 | Error, empty and loading use Aurelia primitives; dates inside Vietnamese lines stay English; "Level" means two different things on one card. |
| **Total** | | | **57.4** | Home page bar is 95 with no category under 4. |

### The child's learning portrait (`family/portrait/*`, ThisWeek, ChildMore)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Weak header: 64 px initials disc and a name in empty space, the aside starting ~200 px lower beside "The latest lesson" (family-home-1280.png y 605-805, right half empty). |
| Information hierarchy | 15 | 3 | 9 | Order (this week, lesson, attendance, homework, points) is right for a parent; points and class reports fall to the end on a phone. |
| Animation (from code) | 15 | 4 | 12 | Only the view-transition carry on the reports link and Disclosure; chevron has `motion-reduce:transition-none`. |
| Functional completeness | 15 | 1 | 3 | Attendance always fails live (Blocker 1); the "latest lesson" can come from a class the child left (Major 2); "Level 4" next to "A1" is ambiguous (Major 5). |
| Navigation and discoverability | 10 | 3 | 6 | Homework and reports links per child; the Homework link silently awards the child a daily point (Major 4). |
| Responsive behaviour | 8 | 3 | 4.8 | No overflow; one-mark attendance strip looks unfinished; orphaned word. |
| Accessibility | 7 | 4 | 5.6 | Marks carry icon + sr-only date and word, legend in words; Absent visible word only in the legend. |
| Performance | 5 | 4 | 4 | Renders only the active tab; fetches nothing itself. |
| Design consistency | 5 | 3 | 3 | Badges and buttons English-only beside bilingual headings; dates English in the Vietnamese line. |
| **Total** | | | **59.4** | |

### Family navigation (`family/FamilyNav.tsx`, `navSections.ts` FAMILY_NAV, `Layout.tsx:201`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Quiet bilingual row with a single brass mark; bar of five evenly spaced, labelled items (family-home-375.png bottom). |
| Information hierarchy | 15 | 4 | 12 | Home / Schedule / Homework / Reports / More is the right phone set; Tuition one level down on a phone is acceptable. |
| Animation (from code) | 15 | 4 | 12 | Colour transitions only; no motion on the sheet, nothing to reduce. |
| Functional completeness | 15 | 3 | 9 | All 10 items open pages that read the selected child; but Homework writes a point for the child on open, the switch hint points to a switcher the screenshots do not show, child pages speak to the child ("My Classes"). |
| Navigation and discoverability | 10 | 4 | 8 | None of the four broken pages is linked; `aria-current` on the item and the More trigger. |
| Responsive behaviour | 8 | 4 | 6.4 | Safe-area padding, 44 px targets, main padded 9 rem so the bubble and bar clear content. |
| Accessibility | 7 | 3 | 4.2 | The More sheet is `role="dialog"` without `aria-modal` or a focus trap; Tab walks into the page behind the scrim. |
| Performance | 5 | 4 | 4 | One cached roster query shared with the shell. |
| Design consistency | 5 | 3 | 3 | Two assistant doors on the family home; header "Family Dashboard" and "Change Password" English-only and heavier than the nav. |
| **Total** | | | **74.6** | |

## 3. Findings (most severe first)

**[Blocker] 1. The register read fails on the live database for every family: `attendance` has no `date` column**
- Evidence: `src/pages/FamilyDashboard.tsx:105-106` (`.select("date, status")...gte("date", since)`) and `:156` (batched, `student_id, date, status`). Live `information_schema.columns` for `public.attendance`: id, session_id, student_id, status, marked_at, marked_by, notes, created_at, updated_at; no `date`, same in `src/integrations/supabase/types.ts:277-288` and the create migration `20251012062405`. Every other reader takes the date from `sessions` (`AttendanceHeatmap.tsx:52-58`, `StudentAttendanceTab.tsx:58-66`). The `.gte("date")` filter was already there before the package (it silently read as "no marks" then); the package now marks the failure, so every portrait in production will show "The register could not be loaded" with a Retry that can never succeed, and "This week's register" never appears. `scripts/familyDashboardBatch.test.ts:81` and the preview fixture give `attendance` a `date` field, which is why the tests and screenshots look right.
- Why it matters: attendance is the parent's second question, and the page now shows a permanent error that looks like a fault every visit.
- Fix: read the register through its lesson: `client.from("attendance").select("student_id, status, sessions!inner(date, status)").in("student_id", ids).gte("sessions.date", since).lte("sessions.date", hanoiToday).neq("sessions.status", "Canceled")` (per-child path the same with `.eq("student_id", kid.id)`), then map to `{ date: r.sessions.date, status: r.status }`. The upper bound matters: seeded placeholder rows (`marked_by IS NULL`, status Present, see `supabase/AGENTS.md` "Enrollment changes are dated") exist for lessons not yet held and would be counted as attended. Fix the test fixture to the real shape (date on the joined session) so it would have caught this. File: `src/pages/FamilyDashboard.tsx` (and `scripts/familyDashboardBatch.test.ts`, lead).

**[Major] 2. "The latest lesson" can be a class the child has left, and is a class note, not the child's**
- Evidence: enrolments read with no date filter (`FamilyDashboard.tsx:108`, `:157`); `lesson_overviews` `.in("class_id", classIds).limit(3)` across every class ever (`:115-120`). Live policy `family_read_children_lesson_overviews` checks only that an enrolment row exists, with no `end_date`. A child who moved from Venus to SKY 1 in October can show Venus's newest note as "The latest lesson" indefinitely, and the family keeps reading that class's notes.
- Why it matters: a parent is told about a lesson their child was not in; for a closed enrolment it is also more than the family needs to read.
- Fix: keep only enrolments covering today (`end_date IS NULL OR end_date >= today`, `start_date <= today`) before the overview read; drop overviews dated before the enrolment start. Ask the lead to raise the policy (add the same date condition) as a separate migration. Files: `src/pages/FamilyDashboard.tsx`; policy for the lead.

**[Major] 3. Tuition outweighs the child, and on a phone the child barely makes the first screen**
- Evidence: family-home-375.png: greeting, 3-line headline, 4-line description and the full-width "This month's tuition" card fill the first ~560 css px; the tabs and the child's name sit at the fold; family-home-1280.png y 385-505 the tuition card is the largest box on the page above the child. `NeedsYouCard` in the unknown state is only that link (`NeedsYouCard.tsx:73-84`).
- Why it matters: a parent's question is "how is my child doing"; the page answers "money" first and a generic "Your family at Happy English Club" second. The owner's ruling (I6) is that the needs-you card says only what is known, not that tuition leads.
- Fix: when the card has no unread sentence, do not render a card: put "This month's tuition ->" as a quiet text link in the Welcome's lower line (or the end of the page). Cut the description to one line (or remove it). Make the h1 the children: "Lê Bảo Châu and Lê Minh Khôi this week" (fallback the current heading for 3+). Target: on a 375 x 812 viewport the child's name, level and "This week" are visible without scrolling. File: `src/pages/FamilyDashboard.tsx`, `src/components/family/NeedsYouCard.tsx`.

**[Major] 4. Opening Homework (bottom-bar item and the portrait link) awards the child a point and advances their streak**
- Evidence: `src/pages/StudentAssignments.tsx:20-24` calls `recordHomeworkVisit` whenever a child is selected; `src/hooks/useLoginChallenge.ts:105-136` inserts `daily_login_rewards` and a `point_transactions` row "Daily check-in: Logged in and checked homework". Nothing checks the role. The new nav (`navSections.ts:245`) and `ChildPortrait.tsx:232` put this one tap from the parent home.
- Why it matters: the parent's visit becomes the child's points and streak (a figure the portrait then shows as earned), and a parent tapping two children's tabs and Homework credits both.
- Fix: in `StudentAssignments.tsx` call `recordHomeworkVisit` only when `role === "student"`. Not this package's file: report to its owner / the lead.

**[Major] 5. Two different "levels" on one portrait**
- Evidence: family-home-onechild-1280.png: header badge "A1 · Level approved by the teacher", the points card "Level 4" (`ChildPortrait.tsx:256`, copy `portrait.pointsLevel` "Level {level}" / "Cấp {level}").
- Why it matters: a parent reads "Level 4" as an English level that disagrees with A1.
- Fix: `portrait.pointsLevel` -> en "Points level {level}", vi "Cấp điểm thưởng {level}" (draft); show it bilingual. File: `src/lib/copy/family.ts`, `ChildPortrait.tsx`.

**[Major] 6. The portrait header is weak and the side column starts at an odd height**
- Evidence: family-home-1280.png y 605-660: initials disc and a name, then nothing (no level for this child); the `Split` begins only after ThisWeek (`ChildPortrait.tsx:287-306`), so the right 40% is empty for ~200 px and the points card starts beside "The latest lesson". Compare the baseline, where name, level, points and attendance sat together.
- Why it matters: the portrait's "who" should read like the cover of a report; here it reads like a form heading.
- Fix: make the header a full-width band: avatar 80-96 px, name in display serif, under it one line of facts (approved level badge or "No approved level yet", class name when backend allows); move the points `Stat` into the header's right side from `lg` (and drop it from the aside), and start the `Split` with "This week" in `main` so both columns start on the same line. File: `src/components/family/portrait/ChildPortrait.tsx`.

**[Major] 7. Visible English-only controls and English dates inside Vietnamese lines**
- Evidence: "Approved lesson note" badge (`ChildPortrait.tsx:186-188`), "See every award ->" (`:257`), unit "points" (`:254`), "Level 4" (`:256`), "Read the whole note" (`:104`), "Ask a question" (`FamilyAssistant.tsx:54`), "Try again" in every ErrorState (family-home-error-1280.png), "Lesson" fallback title (`:311`), "Practice at home:" in ChildMore (`ChildMore.tsx:77`). Vietnamese lines carry `longDate` / `lessonDay` in en-GB: "Xác nhận ngày 9 November 2026", "đã được thêm vào Sun 29 Nov" (family-home-onechild-1280.png y 660, 834).
- Why it matters: the rest of the page is bilingual; parents reading Vietnamese get the actions in English only.
- Fix: render each with `FamilyBi` (or `.vi` beneath in caption); format the Vietnamese date with `toLocaleDateString("vi-VN", ...)` ("9 tháng 11, 2026", "CN 29/11"). Files: `ChildPortrait.tsx`, `FamilyAssistant.tsx`, `ChildMore.tsx`, `ThisWeek.tsx`.

**[Minor] 8. Tapping a child tab also changes the family-level card above the tabs**
- Evidence: `NeedsYouCard.tsx:43` views the bell cache under `["notifications", studentId, role]`; the bell filters by the selected child (`NotificationBell.tsx:83-88`). The card sits above the tabs as if it were about the family, but its sentence changes (or vanishes to "unknown" until the bell refetches) when a tab is pressed.
- Fix: either move the unread sentence inside the portrait ("{n} unread messages about Bảo Châu") or have the card count across all children. File: `NeedsYouCard.tsx` / `FamilyDashboard.tsx`.

**[Minor] 9. "A lesson note was added on {date}" states the lesson's date, not when the note was added**
- Evidence: `ThisWeek.tsx:41-46` passes `lesson_date`; copy `week.lessonNote`.
- Fix: en "There is a note from the lesson on {date}." vi "Có ghi chú của buổi học ngày {date}." (draft). File: `src/lib/copy/family.ts`.

**[Minor] 10. The home's failure body blames the connection whatever failed**
- Evidence: `home.failedBody` "This is a connection problem, not a missing record" shown for any `students` read error, including a permission or schema error (family-home-error-1280.png).
- Fix: en "Your children's records are still there. Nothing was changed." vi "Hồ sơ của các con vẫn còn. Không có gì bị thay đổi." (draft). File: `src/lib/copy/family.ts`.

**[Minor] 11. A missing points summary falls back to the known-wrong per-row figure**
- Evidence: `FamilyDashboard.tsx:292` keeps `c.total_points` (the `student_points` maybeSingle figure, "0 for 51 of 57 children" per its own comment) when the rpc returns no key for that child.
- Fix: no key -> `pointsFailed: true` (or a "not available" state), never the old figure.

**[Minor] 12. Attendance strip with one or two marks looks unfinished; Absent's word only in the legend**
- Evidence: family-home-1280.png y 1190-1300: one 32 px dot under "Last 30 days, oldest first", the sentence repeating "1 of 1". House rule: Absent stays red with its word.
- Fix: with 3 or fewer marks show each as a short row (date, icon, word); otherwise the strip. Put the word under each mark's date for Absent at least. Also "1 of 1 lessons" -> singular when total is 1 (`week.attended`, `att.summary`). File: `AttendanceStrip.tsx`, `ThisWeek.tsx`, copy.

**[Minor] 13. Two assistant doors on the family home**
- Evidence: family-home-375.png: "Ask a question" button at the end and the floating sparkle above the bar; the floating panel is titled "HEC Assistant" with no AI-not-teacher line (`AssistantLauncher.tsx:35-38`).
- Fix: hide `AssistantLauncher` on `/family/dashboard` (lead, shell file).

**[Minor] 14. The phone More sheet is not modal**
- Evidence: `FamilyNav.tsx:187-194` `role="dialog"` with no `aria-modal="true"` and no focus trap; Tab leaves the sheet into the page under the scrim.
- Fix: use the shadcn `Sheet`/Radix Dialog (side bottom), which traps focus and returns it to More.

**[Minor] 15. Smaller craft points**
- "What is due and what was handed / in" orphan at 375 (family-home-375.png homework link): add `text-balance`.
- "More about {name}" opens two earlier class notes, not more about the child (`ChildMore.tsx:50`): rename "Earlier lesson notes".
- The empty state "No children linked" has no action (family-home-empty-1280.png): add the school's phone / Zalo as a link.
- `PointsHistoryDialog` and recharts load with the home (`FamilyDashboard.tsx:24`): `React.lazy` it.
- Dark 375 header: the "Install" button appears as a light box against the dark bar (family-home-dark-375.png top); could not zoom to confirm; shell file, for the lead.

## 4. Verified in code (a-g)

**a. Privacy. Yes, the home reads nothing it must not, with one scope weakness (Major 2).** Reads, all as the parent's own client:
- `students` (id, full_name, avatar_url, is_active): live policies `can_view_student` (linked, secondary, family primary) and `is_family_student AND can_view_classmate`; both are own-family only (functions read live). No other family's child.
- `student_learning_profiles` (summary, cefr_estimate): AI profile, staff-only since 20261117152000; still requested, and `withApprovedLevels` blanks `cefr` and `journey` whatever comes back (`FamilyDashboard.tsx:255`). Recommend deleting the request; it is dead and a stale policy would make it a leak path if a later change used `journey`.
- `student_points` (total_points), then `student_points_summary` rpc: numbers only, scoped by `can_see_student_points`.
- `attendance` (status, [date]): `can_view_student`; fails live (Blocker 1).
- `enrollments` (class_id): `can_view_enrollment`.
- `lesson_overviews` (lesson_date, title, summary, homework): class-level notes; policy requires an enrolment ever, not a current one (Major 2). The text is the class's, so any child the teacher named in it reaches every family of that class (the sample note names "Khôi"); the teacher's approval is the only gate.
- `cefr_assessments` (level, assessed_at): published levels only since 20261117151000 (drafts in `cefr_assessment_drafts`).
- Bell cache (no request), `AssistantChat` -> `chat` function only when the parent sends a message.
- No per-child speaking seconds, no `video_analyses`, no AI drafts, no `teacher_notes`, no staff fields are read.

**b. "The parent home never calls a tuition function": still true.** No `calculate-tuition`, `functions.invoke` or tuition hook in `FamilyDashboard.tsx`, `components/family/*` (excluding `tuition/`), `portrait/*`, `PointsHistoryDialog.tsx`, `ChildMore`, `ThisWeek`. The only invoke in the tree is `AssistantChat.tsx:199` (`chat`). `TuitionCard` (calculate-tuition) is only in the unrouted `FamilyHub` (`pages/Index.tsx`).

**c. Every sentence and figure.** Each is computed only from rows the page read: present/total from register rows (`FamilyDashboard.tsx:133-136`), "This week" from the same rows (`ThisWeek.tsx:32-39`), points from the rpc, level from `cefr_assessments`. Failure handling: a failed register, lesson, points or level read shows an ErrorState or sentence, not "no lessons" or 0 (per-child path marks `att.error`, `enr.error`, `ovError`; batched falls back on any error). But: (1) the register read fails live every time (Blocker 1), so in production the "register could not be loaded" state is permanent; (2) once fixed by a join, the count must exclude future and cancelled lessons or placeholder Present marks count as attended; (3) "This week's register: 1 of 1 lessons attended" counts marked lessons only, which the code says and the attendance sentence says ("marked lessons"), but the This-week line omits "marked": make it "{present} of {total} marked lessons attended"; (4) a missing rpc key falls back to the wrong old figure (Minor 11); (5) an empty enrolment list honestly reads as "No lesson note yet".

**d. "Approved lesson note": mostly honest, but vague and English-only.** Every row reaching a family is either written by a teacher directly (`teachers_manage_lesson_overviews`), published by `approve_transcript_analysis` (an AI draft the teacher approved, possibly edited), or a legacy row kept because `edited_by_teacher` (`20261117100100` deleted the rest). So "approved" is true of every row; but rows carry no approver, the note is about the class, and a model drafted many of them. Proposed: badge en "Class note, checked by the teacher", vi "Ghi chú của lớp, giáo viên đã duyệt" (draft), rendered bilingual; and the empty-state line stays.

**e. Child tabs set the app-wide selection: yes, and more changes than the portrait.** `setStudentId` (`FamilyDashboard.tsx:411`) writes `selected_student_id` to localStorage and the context, so a tab tap also changes: the header switcher; the bell's list and the family-level unread sentence above the tabs (Minor 8); the nav's "Viewing:" name; which child every nav item opens (Schedule, Homework, Reports, Journal, Videos, Gallery, Resources, Exam reports); and the next visit's default child. The surprise is the card above the tabs; and, through Homework, a point for that child (Major 4). Unlike the header switcher (`ProfileSwitcher.tsx:79-82`) the tab does not invalidate the assignment queries; their keys include the id, so it is harmless.

**f. Family navigation: every item works for a family login; none of the four broken pages is linked.** `FAMILY_NAV` (`navSections.ts:242-253`) holds /family/dashboard, /student/dashboard?tab=schedule, /student/assignments, /student/lesson-reports, /tuition, /student/dashboard?tab=reports, /student/journal, /student/videos, /student/class-gallery, /student/resources; each page reads `useStudentProfile` (checked). Not linked: /student/lessons, /student/my-work, /student/vocabulary, /vocabulary, /schedule. Caveats: Homework writes a point for the child (Major 4); child pages address the child ("My Classes"). At 375 px, nothing collides: main has `pb-[calc(9rem+safe-area)]` (`Layout.tsx:207`), the bubble sits above the bar (`AssistantLauncher.tsx:22` now includes family), and the More sheet sits above the bar. The screenshots are short pages, so content under the bubble while scrolled was not seen. The 375 shot's long blank tail looks like the capture height, not the page.

**g. Vietnamese.** Headings, descriptions, section titles, states and nav labels are bilingual and do not collide at 375 px (family-home-375.png, dark too). Missing on screen: see Major 7 (badge, buttons, unit, points level, retry, read-more, "Lesson", "Practice at home:" in ChildMore) and English dates in Vietnamese lines. New keys for a native reader: `src/lib/copy/family.ts` `home.description, home.loading, home.failed, home.failedBody, home.retry, home.retrying, home.noChildren, home.noChildrenBody, home.chooseChild, portrait.level, portrait.levelOn, portrait.points, portrait.pointsLevel, portrait.pointsOpen, portrait.pointsLabel, portrait.pointsPeriod, points.title, points.description, points.loading, points.failed, points.none, points.chartTitle, points.chartUnit, points.chartTruncated, err.lessons, err.register, err.points, err.level, err.nothingChanged, lesson.title, lesson.approved, lesson.none, lesson.noneBody, lesson.practice, lesson.readMore, lesson.readLess, att.title, att.period, att.summary, att.none, att.Present, att.Late, att.Absent, att.Excused, att.legend, week.attended, links.title, links.homework, links.homeworkNote, assistant.title, assistant.label, assistant.note, assistant.open, assistant.close, more.earlier, more.homework, videos.*` (13 keys); `src/lib/copy/navigation.ts` `family.nav, family.home, family.schedule, family.homework, family.reports, family.tuition, family.examReports, family.journal, family.videos, family.classGallery, family.resources, family.more, family.close, family.viewing, family.switchHint`.

## 5. Visual judgement: report or settings page?

Closer to a well-typeset settings page than a personal report. What makes it so: the top belongs to the school (generic headline, a description of the page, a money link), the child's header is an initials disc and a name with nothing beside it, every part is the same "serif title + caption + content" rhythm with hairline dividers, and the right column floats in at an unrelated height. The one-child view (family-home-onechild-1280.png) is the best of the set: the dated lesson with its title, the note and "Practice at home" read like a teacher wrote to me. The empty and failed states are calm, bilingual and honest, but the failed home is a red panel under a full greeting with nothing else, and the empty state gives no way to reach the school. To get to "a report about my child": children's names as the headline, a header band with the level and points, the latest lesson as the hero, tuition as a quiet link.

## 6. What is genuinely good and must not be lost

- Failures are no longer silent: per-part ErrorState with Retry for lessons, register, points and level, carried on a symbol key so the batch test's JSON stays identical (`FamilyDashboard.tsx:74-82`).
- The approved level comes only from `cefr_assessments`, the AI profile is blanked, with its date.
- No tuition function anywhere in the tree; the tuition link states no amount.
- The assistant behind a button with "Written by the assistant (AI), not by a teacher" above it, mounted on first open.
- Attendance marks: icon + tone + word, never colour alone; no percentage, no judgement.
- The family nav: five-item bar, safe area, 44 px targets, `aria-current`, bilingual labels, no broken page linked.
- Tab cross-fade is opacity-only and off at motion "off".

## 7. Could not judge

- Motion (reduced motion forced in captures): judged from code only.
- The header child switcher and the nav's "Viewing: {name}" never appear in the two-child captures; probably the preview's fake shell roster, so whether the switch hint ("choose the name at the top") points at something real was not seen.
- Real Vietnamese quality (not asked), Zalo in-app browser quirks, and whether family RLS allows the `point_transactions` insert in Major 4 (if it does not, the visit still writes `daily_login_rewards` attempts and fails quietly).
- Loading skeletons (no capture of the loading state).
