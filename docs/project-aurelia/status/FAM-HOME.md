Where I am / next step: round 5 (HOMES-R5, R4-FAMILY-HOME corrections) committed on `aurelia/homes-r5` from `d6a3f30e`, see "Round 5" at the end; waiting for the lead's type-check, `bun test scripts/familyDashboardBatch.test.ts` and render. Written, not run.

# FAM-HOME status (package F1, "The Learning Portrait")

Branch `aurelia/fam-home`, base `5cf480a9`. Nothing here was type-checked, built, tested or rendered (standing brief).

## 1. Screens

| Screen / part | What was wrong | What changed | Loading | Empty | Failed | Ready | Phone form | Left |
|---|---|---|---|---|---|---|---|---|
| Family home `/family/dashboard` (`pages/FamilyDashboard.tsx`) | one stretched column of cards; assistant panel beside the facts; jump-link chips; "Loading your children…" text | `Page` + `Welcome` header (greeting and heading, Vietnamese beneath; plays once a day); the needs-you card first under it; for 2+ children `UnderlineTabs` with each full name, opacity cross-fade (`motionDur.tab`, none when motion is off); one portrait per child; the assistant moved to the end as a button | yes (skeleton) | yes (`EmptyState`, no children linked) | yes (`ErrorState` + Retry) | yes | yes (single column, Split stacks main-first) | lead render |
| Child portrait (`family/portrait/ChildPortrait.tsx`, new) | facts as badges ("1/1 classes (30d)"), no dates, no approval line | who (avatar, name in serif, approved level as a brass badge with "Level approved by the teacher · Approved on {date}"); This week; `Split` 8-4: latest lesson (date, "Approved lesson note" badge, title, note, Practice at home only when it exists), attendance strip, homework link; aside: points `Stat` with "See every award", class reports link (Carry kept); "More about" below | via page | lesson: `EmptyState`; attendance: "No register marks in the last 30 days" | lesson notes, register, points, level each say so, with Retry (page refetch) | yes | yes | — |
| Attendance strip (`family/portrait/AttendanceStrip.tsx`, new) | only a fraction badge | one mark per register row (last 30 days, up to 16 newest), icon + tone + sr-only date and word, legend with Vietnamese; the page's own present/total sentence; no percentage | n/a | yes | yes (in portrait) | yes | wraps | — |
| This week (`family/ThisWeek.tsx`) | one fact | adds "This week's register: {present} of {total} lessons attended." from dated rows; note fact kept | n/a | renders nothing | n/a | yes | yes | — |
| More about (`family/ChildMore.tsx`) | accordion with boxes in boxes | fx `Disclosure` opening in place, earlier approved notes as a `Timeline`; level moved to the portrait header | n/a | renders nothing | n/a | yes | yes | — |
| Needs-you card (`family/NeedsYouCard.tsx`) | shadcn Card | Aurelia `Surface`; logic and words unchanged (Index.tsx still imports it) | n/a | n/a | n/a | yes | yes | — |
| Assistant (`family/portrait/FamilyAssistant.tsx`, new) | always-open AI panel beside teacher facts | a button "Ask a question"; opens the unchanged `AssistantChat` in place under a worded label "Written by the assistant (AI), not by a teacher"; mounted on first open | chat's own | chat's own | chat's own | yes | full-width button | the floating launcher (shell) still shows too |
| Points history dialog (`student/PointsHistoryDialog.tsx`) | text loading, failure read as text only, list only | `SkeletonRows`; `ErrorState` + Retry; `EmptyState`; "Points by week" `ChartFrame` bar chart of the LISTED rows summed per Monday-Sunday week, `DataReveal` once, with summary sentence; drawn only with 2+ weeks and an untruncated list (else a sentence says why) | yes | yes | yes | yes | dialog scrolls | — |
| Parent videos `/watch/:token` (`pages/ParentVideos.tsx`) | spinner; one message for a bad link and a failed read | `Page` reading width; Vietnamese beneath; skeleton; bad/expired link (function 404) as its own calm state; other failures `ErrorState` + Retry; none yet `EmptyState`; grade as a brass badge with its word; "Teacher's note, approved" | yes | yes | yes | yes | yes | — |
| TuitionCard (`student/TuitionCard.tsx`, family hub `/`) | failure toast + "No tuition data available" | `Surface`, `Money` for every amount (figures as given; the "-" before discounts kept), `SkeletonCard`, failure says so (no retry: a retry would be a second calculate-tuition call, which saves the bill) | yes | yes | yes (no retry) | yes | yes | — |
| AssignmentsList (`student/AssignmentsList.tsx`, family hub `/`) | bare "Loading assignments...", failure read as empty, red due chip without a word | `SkeletonRows`, `ErrorState` + Retry, `EmptyState`; `StatusBadge` chips; past-due chip still red, now with "Past due" | yes | yes | yes | yes | yes | — |

## 2. Defect fixes

- `pages/FamilyDashboard.tsx` `withPoints`: before, a failed `student_points_summary` read silently showed the old per-row `student_points` figure (often 0); after, the child is marked `pointsFailed` and the portrait says "The points could not be loaded" with Retry.
- `pages/FamilyDashboard.tsx` `withApprovedLevels`: before, a failed read showed no level; after, `levelFailed` and a sentence "The approved level could not be loaded just now."
- `pages/FamilyDashboard.tsx` fetchChildren (per-child path): before, a failed attendance, enrolment or lesson_overviews read became "no marks" / "No recent lesson note"; after, the failure rides on a symbol key (`PORTRAIT_EXTRA`) and the portrait shows `ErrorState` + Retry for that part. The batched path already fell back to the per-child path on error; a failed lesson_overviews read there is now marked too.
- `pages/ParentVideos.tsx`: before, every error said "This link is not valid any more"; after, only the function's 404 does, other failures get Retry.
- `student/TuitionCard.tsx`, `student/AssignmentsList.tsx`, `student/PointsHistoryDialog.tsx`: failure no longer reads as "no data / no assignments".

Read changes (the prompt allows a column on an existing select): `attendance` selects gain `date` (`"date, status"`, `"student_id, date, status"`). Same tables, filters, limits. `cefr_assessments.assessed_at` was already selected and is now kept as the level's date. `scripts/familyDashboardBatch.test.ts` compares `JSON.stringify(fetchChildren(...))` with the original: the new data sits on a symbol key, which JSON skips, so the output is unchanged; the lead should run that suite.

Selection: the tabs read and write the app's one selection, `StudentProfileContext` (`setStudentId`, the header switcher's own setter and localStorage key; no new key). Pressing a tab therefore also changes the header switcher, the bell and `/student/assignments`, which the portrait's Homework link opens for that child. Without a stored choice the first child is shown and nothing is written until a tab is pressed.

## 3. Strings added (`src/lib/copy/family.ts`, all `draft: true`)

Keys `home.description`, `home.loading`, `home.failed`, `home.failedBody`, `home.retry`, `home.retrying`, `home.noChildren`, `home.noChildrenBody`, `home.chooseChild`; `portrait.level`, `portrait.levelOn`, `portrait.points`, `portrait.pointsLevel`, `portrait.pointsOpen`, `portrait.pointsLabel`, `portrait.pointsPeriod`; `points.title`, `points.description`, `points.loading`, `points.failed`, `points.none`, `points.chartTitle`, `points.chartUnit`, `points.chartTruncated`; `err.lessons`, `err.register`, `err.points`, `err.level`, `err.nothingChanged`; `lesson.title`, `lesson.approved`, `lesson.none`, `lesson.noneBody`, `lesson.practice`, `lesson.readMore`, `lesson.readLess`; `att.title`, `att.period`, `att.summary`, `att.none`, `att.Present`, `att.Late`, `att.Absent`, `att.Excused`, `att.legend`; `week.attended`; `links.title`, `links.homework`, `links.homeworkNote`; `assistant.title`, `assistant.label`, `assistant.note`, `assistant.open`, `assistant.close`; `more.earlier`, `more.homework`; `videos.*` (eyebrow, title, titlePlain, description, loading, badLink, badLinkBody, failed, failedBody, none, noneBody, note, grade). English and Vietnamese drafts are in the file; every one needs a Vietnamese reader. TuitionCard and AssignmentsList strings stay English (the family hub had no copy module use; unchanged scope).

## 4. Needs the lead

- `Layout.tsx` `<main>` already has `px-4` and vertical padding; the family Page passes `px-0 pt-0` to avoid double gutters. A shell decision for every Aurelia page.
- The floating `AssistantLauncher` (shell) still shows on the family home beside the new in-page button; consider hiding it on `/family/dashboard`.
- The global `ProfilePicker` still blocks the family home for 2+ children without a stored choice (F3 package).
- `docs/VIETNAMESE_DRAFTS.md` should list the new draft keys.
- Run `bun test scripts/familyDashboardBatch.test.ts` (fetchChildren region edited) and `node scripts/pgtest/run.mjs` (app typecheck).
- Preview: `?screen=family` in `preview/visual-ux`; fixtures need attendance rows WITH `date`, a lesson_overview this week, a cefr row with `assessed_at`, two children (tabs), and error toggles for attendance / lesson_overviews / `student_points_summary` to see each ErrorState. `/watch/:token` needs a 404 and a 500 fixture.

## 5. Needs backend (designed, not built)

- The child's class name and teacher on the portrait: enrolments are read for `class_id` only; class names need a join the page does not make.
- The teacher's name on an approved note: `lesson_overviews` has no teacher or approver column; `teacher_notes` are not read here.
- Homework due / handed in on the home: the page reads no homework (`get_student_homeworks` would be a new query); the portrait links to `/student/assignments` instead.
- Points over time on the home: the home holds no dated award rows; the weekly chart lives in the points history dialog, from its own rows.
- Lessons HELD (not only marked) for "attended of held".
- Teacher's name on a parent video's note (`parent-video-page` returns none).

## 6. Files deleted

None.

# Round 2 (corrective, 29 Nov 2026; branch `aurelia/fam-home-r2`, base `15bcf479`)

Written, not run: nothing here was type-checked, tested or rendered.

## The blocker: the register read (lead decision 1)

`attendance` has no `date` column (types.ts: id, session_id, student_id, status, notes, marked_at, marked_by, created_at, updated_at). The date and the cancelled state are the lesson's (FK `attendance_session_id_fkey`; embed syntax as in `src/lib/teacherAccess.ts:144-150`; cancelled is stored as `Canceled`, enum `session_status`).

Before (both paths failed live; the per-child fallback made every child 0 of 0, after round 1 a permanent "could not be loaded"):
- batched: `from("attendance").select("student_id, date, status").in("student_id", ids).gte("date", since)`
- per child: `from("attendance").select("date, status").eq("student_id", kid.id).gte("date", since)`

After (`src/pages/FamilyDashboard.tsx`, fetchChildren region):
- batched: `from("attendance").select("student_id, status, sessions!inner(date, status)").in("student_id", ids).gte("sessions.date", since).lte("sessions.date", today).neq("sessions.status", "Canceled")`
- per child: `from("attendance").select("status, sessions!inner(date, status)").eq("student_id", kid.id).gte("sessions.date", since).lte("sessions.date", today).neq("sessions.status", "Canceled")`
- `today` / `since` are Hanoi calendar days (UTC+7, `hanoiDay`, the same day as `todayKey()`); since = today - 30. `registerRows` repeats the rule on what comes back (no lesson, cancelled, before since, after today = not counted) and maps to `{ date: sessions.date, status }`.
- A failed register read stays `null` on the extras (shown as failed), never 0 of 0.

`scripts/familyDashboardBatch.test.ts` rewritten: real-shaped rows (no `date` on attendance; `sessions: { date, status }` embedded; enrolments with `start_date` / `end_date`), a fixed Hanoi clock; the fake client gained `lte`, `neq` and dotted (embedded) filters. Cases: batched == per-child byte for byte including the symbol extras (1, 2, 6 children; fewer requests); untouched fields equal the original 6f0af6e read (which on real rows saw 0 marks: the bug, asserted); duplicates; row-cap fallback; a failed register read is `null`, not zero; a future lesson's mark and a cancelled lesson's mark are not counted; a note from a left class or from before joining is not the latest lesson.

## The other findings

| Finding | Done | What |
|---|---|---|
| Major 2 latest lesson from a left class | fixed (read fix 2) | enrolments select `class_id, start_date, end_date`; notes asked for only for classes the child is enrolled in today (the reviewer's fix); `lesson_overviews` select gains `class_id` (needed to apply the rule; stripped before the portrait); a note is kept only when its lesson date falls inside an enrolment of that class (the lead's rule). `.limit(3)` unchanged, so a child may show fewer than 3 notes. Policy: Needs the lead. |
| Major 3 tuition outweighs the child | fixed | hero, generic headline and description removed. Phone order: one greeting line (the h1, with sr-only "Family home"), the tabs (2+), then in the child's panel: the unread alert (only when the bell has unread rows), the band, the tuition row (quiet, hairlines top and bottom, no box), then the Split. The child's full name at display size is the page's display line. `NeedsYouCard` kept unchanged for `pages/Index.tsx`; new `UnreadAlert` and `TuitionRow` in the same file. The "No new messages" + Pip reassurance is no longer on the home (it stays on the hub card). |
| Major 4 Homework gives a point | not mine | Needs the lead (owner decision). |
| Major 5 two levels | fixed | `portrait.pointsLevel` "Points level {level}" / "Cấp điểm thưởng {level}", in the Stat's faint hint under the figure; the approved CEFR level is the only "level" in the band; "No approved level yet" when there is none. |
| Major 6 weak header, aside 200 px low | fixed | one band: avatar 56 / 80 px, name in the display serif at `text-hec-display`, `leading-[1.2]`, never cut (NAME); level badge with its date; "This week" as one or two lines under an eyebrow; the Split starts right after, so "The latest lesson" and the points card share the top edge. |
| Major 7 English-only controls, English dates in Vietnamese | fixed | the note badge, read more / less, assistant button, points unit, "See every award", points level, retry (every ErrorState on the home, the points dialog and parent videos), the "Lesson" fallback, "Practice at home" in ChildMore. Vietnamese dates numeric through `src/components/family/familyDates.ts` (`dayVi` "T6 20/11", `longVi` "20/11/2026"); `FamilyBi` gained `viVars` and `inline`. No Vietnamese date formatter for this existed (Grep `vi-VN`: only `lib/invoice/formatter.ts`). |
| Minor 8 card changes with the tab | fixed | the unread alert sits inside the selected child's panel. |
| Minor 9 note date | fixed | "There is a note from the lesson on {date}." |
| Minor 10 failure body | fixed | "Your children's records are still there. Nothing was changed." |
| Minor 11 points fallback | fixed | no summary entry for a child -> `pointsFailed`. |
| Minor 12 one-mark strip, Absent word | fixed | 3 marks or fewer: rows (date en + vi, icon, word en + vi), newest first, period "Last 30 days"; more: the strip with "Absent" under each Absent mark; singular counts (`att.summaryOne`, `week.attendedOne`); "marked lessons" in the week line. |
| Minor 13 two assistant doors | not mine | shell (`AssistantLauncher`). |
| Minor 14 More sheet not modal | not mine | `FamilyNav.tsx` is excluded from my files. |
| Minor 15 orphan "in" | fixed | `text-balance` on the homework link text. |
| Minor 15 "More about {name}" | fixed | "Earlier lesson notes". |
| Minor 15 empty state has no action | not done | the app holds no school phone or Zalo link; inventing one is not allowed. |
| Minor 15 recharts in the home bundle | fixed | `PointsHistoryDialog` is `React.lazy` + `Suspense`. |
| Minor 15 Install button in dark | not mine | shell. |

## Strings (round 2, all `draft: true`)

Changed: `week.lessonNote`, `child.more`, `home.failedBody`, `portrait.pointsLevel`, `lesson.approved` (the reviewer's wording), `week.attended`. New: `home.srTitle`, `portrait.noLevel`, `portrait.pointsUnit`, `portrait.asideLabel`, `lesson.untitled`, `week.attendedOne`, `week.nothing`, `att.summaryOne`, `att.periodRows`. `home.heading` and `home.description` are no longer shown (kept in the module).

## Needs the lead (round 2)

- Major 4: `StudentAssignments.tsx` records a homework visit (a point and the streak) when a parent opens Homework. Owner decision: young children use the family login, so who is on the page is not known.
- Policy `family_read_children_lesson_overviews` checks only that an enrolment exists: add the date condition (lesson_date inside an enrolment of that class) in a new migration. The page filters; the policy does not.
- Preview fixture (`preview/visual-ux/fixtures.ts`): attendance rows in the real shape `{ id, session_id, student_id, status, notes, marked_at, marked_by, sessions: { date: "YYYY-MM-DD", status: "Held" | "Scheduled" } }` with NO `date` of their own, dates from today back to 29 days on the Hanoi clock, none in the future; enrolments need `start_date` (before the notes' dates) and `end_date: null`; lesson_overviews rows need `class_id` matching an enrolment. The fake builder must accept `.lte`, `.neq` and dotted filters (`sessions.date`, `sessions.status`) on the embedded row. One child with 1-3 marks (rows), one with 4 or more including an Absent (strip).
- `fetchChildren` still asks for `student_learning_profiles` (blanked by withApprovedLevels); the reviewer recommends removing the request; not a named read fix, so left.
- Hide `AssistantLauncher` on `/family/dashboard`; make the More sheet modal; the Install button in dark; a school contact (phone / Zalo) for the "No children linked" state.
- `docs/VIETNAMESE_DRAFTS.md`: add the round 2 keys.

# Round 3 (corrective, 29 Nov 2026; branch `aurelia/fam-home-r3`, base `fcd3a550`)

Where I am / next step: round 3 committed on `aurelia/fam-home-r3`; waiting for the lead's type-check, `bun test scripts/familyDashboardBatch.test.ts`, render (phone first) and review. Written, not run: nothing here was type-checked, tested or rendered.

## 1. The register counts only lessons really held (lead decision 1)

Stored spelling: `sessions.status` enum `session_status` = "Scheduled" | "Held" | "Canceled" (types.ts:6793); the register's save sets `status: 'Held'` (`teacher/AttendanceMarking.tsx:223`). Every scheduled lesson carries a seeded "Present" row nobody made (`supabase/AGENTS.md`), so the old read counted a lesson later today, and any past lesson whose register was never saved, as attended.

Before (round 2):
- batched: `from("attendance").select("student_id, status, sessions!inner(date, status)").in("student_id", ids).gte("sessions.date", since).lte("sessions.date", today).neq("sessions.status", "Canceled")`
- per child: `from("attendance").select("status, sessions!inner(date, status)").eq("student_id", kid.id).gte("sessions.date", since).lte("sessions.date", today).neq("sessions.status", "Canceled")`
- `registerRows` dropped a row with no lesson, a cancelled lesson, or a date outside `since..today`.

After (round 3, `src/pages/FamilyDashboard.tsx`, fetchChildren region):
- batched: `... .gte("sessions.date", since).lte("sessions.date", today).eq("sessions.status", "Held")`
- per child: `... .gte("sessions.date", since).lte("sessions.date", today).eq("sessions.status", "Held")`
- `registerRows` drops every row whose lesson's status is not `"Held"` (constant `HELD`), plus no lesson / outside the window as before. Same window: the last 30 days up to today, Hanoi.
- "This week", the strip, the rows and both counts read only these rows, so a scheduled or cancelled lesson contributes nothing whatever its date and rows. A held lesson marked Absent counts as held, not attended.

Test (`scripts/familyDashboardBatch.test.ts`): the old "today: counts" case is replaced. Both paths: held last week (counts), held today (counts), scheduled today with seeded Present (not counted), scheduled 6 days ago with seeded Present (not counted), held Absent (held, not attended), scheduled future, Held but future-dated, cancelled, older than 30 days -> `{ present: 2, total: 3 }`. A second case: a scheduled lesson today counts 0 of 0, the same lesson once Held counts 1 of 1.

## 2. The register may be short: say so (lead decision 2)

The family's read of `sessions` is "Enrolled or teaching users view sessions" (`20260711235255`) through `is_student_enrolled_in_class` (`20260515144649`), which requires an enrolment in that class with `end_date IS NULL`. `sessions!inner` drops a lesson the family cannot read, with no error.

Page side (no query change; the enrolments are already read with their dates): `registerMayBeShort(enrolments, since, today)` is true when the child has an enrolment with an `end_date` on or after `since`, that started by today, and no open-ended enrolment in the same class; also true when the enrolments could not be read. It rides on the portrait extras in both paths (same value, the batched == per-child test still compares them byte for byte). When true:
- under the register: "Lessons of a class your child has left, or is due to leave, may be missing from this list." (the page holds no class names: enrolments are read without them, so no name is shown);
- the empty register says "No register marks to show for the last 30 days." (never "No register marks in the last 30 days") followed by that line;
- "This week" with no marks says "No register marks to show yet this week. The register below may be incomplete."
Test: six enrolment shapes, both paths; a failed enrolments read; the ordinary family is not flagged.

## 3. Points history bilingual (lead decision 3)

`PointsHistoryDialog.tsx`: title (FamilyBi, name), a "Period · Khoảng thời gian" caption over the picker, loading label, failure (title + "Nothing was changed."), empty, the total line ("{period}: {total} points from {count} awards", singular form), "Only the newest {n} are listed.", chart title / unit / period, tooltip ("Week of 16/11 · Tuần bắt đầu 16/11", "{n} points · {n} điểm"), the chart's summary (English spoken; the Vietnamese sentence visible under the chart), category words (six keys with Vietnamese), row dates ("Fri 20 Nov · T6 20/11"). The Vietnamese period is built from `from_date` / `to_date` only (`periodVi`: "tháng 11/2026", "tuần 23/11/2026 - 29/11/2026", "học kỳ ...", "từ trước đến nay"); the server's English label is never inside a Vietnamese line. Axis labels are numeric ("16/11"). The query is unchanged (the dates were already read; the result now also carries `labelVi`).

## 4. Homework point (lead decision 4)
Not mine; untouched.

## 5. Remaining bilingual gaps, empty state, dead request (lead decision 5)

- Strip: each mark's date is English over the Vietnamese numeric date ("20 Nov" / "20/11"); Absent stays red with "Absent" over "Vắng mặt" under its mark; the key (now directly under the strip, above the count) gives each state English over Vietnamese; sr-only Vietnamese per mark; bilingual list labels. Rows: the date column is fixed and the mark sits beside its word (no wide gap).
- "No children linked": says what to do ("Tell the office your child's full name and the phone number or email you sign in with. When they have linked it, press Check again.") with one action, "Check again · Kiểm tra lại" (refetch). No phone number invented.
- `student_learning_profiles` is no longer requested in either path; `cefr` / `journey` leave fetchChildren as null (the result shape is unchanged; withApprovedLevels sets the approved level). Test: the untouched-fields case now compares id, name, avatar and points with the original, asserts no profile request and null cefr / journey.

## 6. Other R2 Minors

| Minor | Done | What |
|---|---|---|
| 1 select string unchecked | done | the fake records each select; a new test parses types.ts and asserts every attendance select (both paths) names only `attendance.Row` columns and embeds `sessions!inner(...)` with `sessions.Row` columns |
| 2 This week on the device clock | done | `ThisWeek.tsx` `inHanoiWeek` from `todayKey()` (Monday-Sunday) |
| 3 level date a day off | done | `familyDates.ts`: a timestamp with a zone is moved to the Hanoi day before formatting |
| 4 strip Vietnamese | done | item 5 |
| 5 craft | done | tuition row `rounded-none`; aside sticky from lg (`stickyAside`) and Homework moved into the aside so the columns balance; note badge one line (English) with its Vietnamese as a caption beside it, wrapping alone at phone width; initials = the given name's (last word) initial |
| 6 empty state | done | item 5 |
| 7 class notes may name children | no code | the teacher's approval screen is not mine: Needs the lead |
| 8 dead profile request | done | item 5 |

## Craft pass (portrait)

- The band is the page's visual peak: a lifted surface (`surfaceClass("raised", "lg")`) with one brass rule on top, avatar, the name at display size, the approved level, then "This week" under a hairline.
- "This week" states the register only. Its "There is a note from the lesson on {date}" line is gone: "The latest lesson" right below states that date with the note (a fact said once). With no marks it says "No register marks yet this week." when a note this week exists below, else the round-2 sentence.
- Phone order: [unread], band, tuition row, The latest lesson, Attendance, Points, Homework, Daily class reports, Earlier lesson notes. Each section: one heading, one fact, at most one action.
- Desktop: main = lesson + attendance; aside = points, homework, reports, sticky from lg; both start at the Split's top edge.

## Strings (round 3, all `draft: true`)

`att.mayBeShort`, `att.noneMaybe`, `week.nothingMaybe`, `week.noMarks`, `home.noChildrenSteps`, `home.checkAgain`, `points.periodLabel`, `points.total`, `points.totalOne`, `points.truncated`, `points.chartSummary`, `points.week`, `points.cat.homework|video|participation|streak|reading_theory|vocabulary_quiz|other`. No longer shown: `week.lessonNote`, `home.noChildrenBody` (kept in the module).

## Needs the lead (round 3)

- POLICY (raise with the owner): families read `sessions` only through `is_student_enrolled_in_class(auth.uid(), class_id)`, which requires `e.end_date IS NULL`. So a lesson of a class the child left (or whose enrolment has any end date, even a future one) is invisible to the family, and the register silently loses it. Exact condition to add, in a new migration (a new helper, the policy OR-ed): the caller can view the student (`can_view_student`) AND that student has an enrolment `e` with `e.class_id = sessions.class_id AND sessions.date BETWEEN e.start_date AND coalesce(e.end_date, 'infinity')`. Then `registerMayBeShort` can go.
- Policy `family_read_children_lesson_overviews` (carried from round 2): add the lesson-date-inside-enrolment condition.
- `src/components/leaderboard/PeriodPicker.tsx` is English only (Week / Month / Term / All time, month names, aria-labels); the dialog captions it bilingually. A `labels` prop (or Vietnamese captions) there would finish it.
- Teacher approval screen for class notes: say "every family in this class will read this" (R2 Minor 7).
- `docs/VIETNAMESE_DRAFTS.md`: add the round 3 keys.
- Preview fixtures (`preview/visual-ux/fixtures.ts`), attendance rows in the real shape `{ id, session_id, student_id, status, notes: null, marked_at, marked_by, sessions: { date, status } }`:
  - a held lesson: `sessions: { date: <a day in the last 30, Hanoi>, status: "Held" }`, status "Present" / "Late" / "Absent" (shown, counted);
  - a scheduled lesson today: `sessions: { date: <today, Hanoi>, status: "Scheduled" }`, status "Present", `marked_by: null` (must NOT show or count);
  - an ended enrolment: an `enrollments` row `{ student_id, class_id: "cOld", start_date: <~120 days ago>, end_date: <~10 days ago> }` and no open-ended `cOld` row (shows the "may be missing" line); a child whose only rows are of that class shows "No register marks to show for the last 30 days." plus the line.
  - The fake must apply `.eq("sessions.status", "Held")` on the embedded row (dotted filter), as it already does `.gte` / `.lte` on `sessions.date`. It no longer needs `student_learning_profiles`.
- Look at by eye: family home at 375 (band surface, strip with Absent over "Vắng mặt", key under the strip), 1280 (columns level, sticky aside), the points dialog in a month with 2+ weeks of awards and in an empty week, the empty family.

# Round 4 (corrective, design and copy; 29 Nov 2026; branch `aurelia/fam-home-r4`, base `0167f576`)

Written, not run: nothing here was type-checked, tested or rendered. No query, filter, write or storage key changed; the result shape of `fetchChildren` is unchanged (the batch test needs no change). The home still calls no tuition function and shows nothing staff-only, AI-drafted or unapproved.

## Functional items

1. **A possibly short register is never presented as the whole week (R3 Major 1).** New pure module `src/components/family/weekSentence.ts`. `registerFraming(mayBeShort)` is the ONE rule, read by both `ThisWeek` (the band) and `AttendanceStrip` (the register): when the family's read may be missing lessons, every count says "shown" ("Châu attended 2 of the 3 lessons shown for this week.", "5 of the 7 marked lessons shown were attended") and the caveat ("Lessons of a class your child has left, or is due to leave, may be missing...") stands directly under the count, English with Vietnamese, in both places. Commit 0261952a.
2. **The home selects the child it shows (R3 Major 2).** `FamilyDashboard.tsx`: an effect calls the context's own `setStudentId(children[0].id)` (the setter the tabs and the header switcher use; no new key, no context change). Guards: only after `isHydrated` (the stored choice has been read); only once the children query is ready with at least one child; only when `studentId` is unset (an existing choice, valid or stale, is never overridden; ProfilePicker clears a stale one itself, after which this may run); at most once per visit (`useRef`). The picker's effect depends only on `[user, role]`, so it does not re-run on this write: no loop. Commit 992e3c46.

## The week sentence (`weekSentence`, every branch)

Given name = last word of the full name. Attended = Present or Late. Day = "Fri 27 Nov" / "T6 27/11".

| Register | Marks this week | Sentence (English; Vietnamese beneath) |
|---|---|---|
| read failed | - | none (the register part shows the failure) |
| complete | 0 | "No lessons have been marked for {name} yet this week." |
| may be short | 0 | "No lessons to show for {name} yet this week." + caveat |
| complete | 1, attended | "This week {name} attended the lesson on {day}." |
| complete | 1, not attended | "This week the register for {day} marks {name} as absent / excused." |
| may be short | 1, attended | "{name} attended the one lesson shown for this week, on {day}." + caveat |
| may be short | 1, not attended | "The one lesson shown for this week, on {day}, marks {name} as absent / excused." + caveat |
| may be short | 2+ | "{name} attended {a} of the {n} lessons shown for this week." + caveat |
| complete | 2, both attended | "{name} attended both lessons marked so far this week." |
| complete | 3+, all attended | "{name} attended all {n} lessons marked so far this week." |
| complete | 2+, none attended | "{name} attended none of the {n} lessons marked so far this week." |
| complete | 2+, some | "{name} attended {a} of the {n} lessons marked so far this week." |
| any | + latest note in this week | second sentence: "A class note from the lesson on {day} is below." |
| failed, no note this week | | nothing (no week block in the band) |

"marked" is kept: a lesson counts only once its register was saved (Held). Points are not in the sentence: the home holds no dated awards.

## Design items

| Item | Done | What |
|---|---|---|
| a band as the peak | done | Raised surface, one brass rule, more air; avatar and full name in the display serif side by side, the approved level under them; the week sentence at body size, Vietnamese beneath, smaller and quieter. From lg two columns (who 7 / this week 5, vertical hairline): no empty right half (R3 Minor 4). |
| b reading order, weights | done | `Part` (portrait-local): eyebrow (English uppercase, Vietnamese not), one serif heading with its Vietnamese beneath in the sans, one fact sentence, content, at most one action. The latest lesson = h1 step, eyebrow "From the classroom", the lesson's title as heading, fact "A class note from the lesson on {day}, checked by the teacher." (badge pill gone), the note at reading width, "To do at home" set apart in a well with a brass edge. Attendance = h2 step, eyebrow "Last 30 days", its count sentence FIRST, then rows or strip and key. Points and the other pages = h3 step in the aside; Homework, Daily class reports and This month's tuition are one hairline list under "Homework, reports and tuition" (one form, R3 Minor 4). Removed: the repeated "Last 30 days" description, the tuition row under the band. The points part has no eyebrow (it would only repeat its heading). |
| c first screen at 375 x 812 | done by arithmetic, not seen | greeting line (small), tabs, band (name, level, week sentence), then the lesson's eyebrow, title, fact and the start of the note; the unread alert, when there is one, above the band. |
| d typographic craft | done | One ladder: display (name) > h1 (lesson title) > h2 (attendance) > h3 (aside) > body > small > caption; spacing on the 4-48 scale; hairlines between parts, no cards except the band and the practice well; bilingual pairs as pairs with `text-pretty`; tabular figures. Dates "Fri 27 Nov" / "T6 27/11" in sentences and rows; the level's approval date stays long ("9 November 2026" / "09/11/2026") because it may be in another year. |
| e states | done | Loading: `PortraitSkeleton` shaped like the band and the first two parts. Failed part: what could not be read + "Nothing is wrong with {name}'s record: this page could not read it just now." with Retry; failed home: "Nothing is wrong with your children's records: ... Nothing was changed." No children unchanged (steps + Check again). One child: no tabs, aside filled. |
| f desktop | done | Main = lesson, attendance, earlier notes; aside = points and rows, sticky from lg; both start on the same line (the aside's first part drops its hairline from lg). |
| g dark mode | done in code | every colour an `hec-` token; not seen |
| h motion | done | `Welcome` plays on the band only (avatar settles, name rises; once a day, scope "family-home"); the greeting is a plain h1; Page entrance off; the child cross-fade plays only after a tab switch; `Disclosure` for earlier notes; the one `DataReveal` stays in the points dialog. |

Also: the level and points reads run together after fetchChildren (same two requests; R3 performance); the assistant section has one icon.

## R3 Minors

| Minor | Done | Why / what |
|---|---|---|
| 1 PeriodPicker English, 36 px radios | not mine | `leaderboard/PeriodPicker.tsx` is read-only to me. Needs the lead: optional `labels` (Vietnamese kinds, "tháng 11/2026", bilingual aria-labels) and `min-h-hec-target` radios. |
| 2 week fact reads like a register | done | the week sentence |
| 3 placeholder rows count as Present | not done | lead decision; no query change this round |
| 4 craft | done in my files | band's empty half, one form for the rows, rows and strip both oldest first, band-shaped skeleton. Install control: shell. |
| 5 note dated today, lesson not held | no change | as R3 says |
| 6 picker initials, switcher fallback, "Home" title | not mine | ProfilePicker (another agent), ProfileSwitcher, shell |
| 7 next lesson | not done | needs a new sessions read (not allowed this round) |
| 8 class-notes policy | not mine | migration |

## Strings (round 4, all `draft: true`)

`week.s.one|oneMarked|both|all|some|none|empty|shownOne|shownOneMarked|shown|emptyShown|note`, `week.mark.Absent|Excused`, `att.summaryShown|summaryShownOne`, `sec.lesson|lessonFact|practice|attendance|points|pointsFact|pointsFactOne|pages|pagesTitle|pagesFact`, `err.recordSafe`, `home.failedSafe`. Not used now (kept): `week.attended*`, `week.nothing*`, `week.noMarks`, `att.period*`, `lesson.approved`, `sec.points*`. `TuitionRow` is no longer used by the home (still exported).

## Needs the lead (round 4)

- Type-check (`ChildPortrait.tsx` rewritten; `Welcome` renders the band's name with `as={headingLevel}`); render 375 first screen, 1280 two children and one child, dark 375, loading, a failed part, and a child with an ended enrolment (the "shown" wording and the caveat in BOTH the band and the register).
- A test for `weekSentence` / `registerFraming` belongs in `scripts/` (read-only to me): one case per row of the table above.
- Carried: PeriodPicker labels, picker initials, switcher Vietnamese, Install control, next lesson, placeholder rows, both policies.

## Files deleted

None. Added: `src/components/family/weekSentence.ts`, `src/components/family/portrait/PortraitSkeleton.tsx`.

## Round 5 (HOMES-R5, corrective, branch `aurelia/homes-r5` from `d6a3f30e`; R4-FAMILY-HOME) - written, not run

| Finding | State | Where |
|---|---|---|
| F1 / Minor 2: the caveat says "list" in the band, blames a left class on a failed read | **Done.** `registerFraming(mayBeShort, { cause, where, name })`: under the band's sentence `att.mayBeShortBand` ("... may not be counted here", no list); when the enrolments read FAILED `att.mayBeShortUnread` ("This page could not check whether any of {name}'s lessons are missing here: part of the record could not be read."), in the band and the register; the register keeps `att.mayBeShort` for an ended class. The cause rides on the portrait extras (`registerShortCause`, "ended" / "unread"); `registerMayBeShort` itself is unchanged, so `familyDashboardBatch.test.ts` reads the same value (the extras gain one key, equal in both paths). | `weekSentence.ts`, `ThisWeek.tsx`, `AttendanceStrip.tsx`, `ChildPortrait.tsx`, `FamilyDashboard.tsx` |
| F1 / Minor 4: "shown" counts marks the strip does not draw | **Done.** When the count covers more marks than the strip draws (newest 16), one line under the summary: "The newest {k} are drawn below." | `AttendanceStrip.tsx` |
| F2 / Minor 3: placeholder Present read as "attended" | **Not changed, as ruled.** The page reads `status, sessions!inner(date, status)`; a seeded placeholder (marked_by NULL, Present) on a Held lesson and a real Present have the SAME fields there, so the page cannot tell them apart. Telling them apart needs `marked_by` in `ATT_COLUMNS` (a read change, the lead's) or a live check that every register save writes every child's row. | - |
| F3 / Minor 1: "checked by the teacher" on every note | **Done (say nothing about approval).** `sec.lessonFact` is "A class note from the lesson on {day}." The lead should still run the 20261117100100 check on live. | `family.ts` |
| Minor 5: loading does not hold the tab row | **Done.** The skeleton draws a tab-row placeholder when the shell's cached roster (`shellStudentsKey(user.id)`, read with `getQueryData`, never a request) has two or more children. | `PortraitSkeleton.tsx` (`tabs`), `FamilyDashboard.tsx` |
| Minor 6: no test for the sentence | **Not done** (scripts are read-only): lead. | - |
| Minor 7: note line said twice; "so far"; "Elsewhere" framing | **Done.** The band no longer says "A class note ... is below" (ThisWeek passes `noteDay: null`; the lesson part right under it says it); `week.s.one` "This week so far, {name} attended the lesson on {day}."; "Elsewhere" is one heading and three rows (eyebrow and fact sentence removed). | `ThisWeek.tsx`, `family.ts`, `ChildPortrait.tsx` |
| Minor 8: shell leftovers (Install, picker initials, switcher fallback, "Home", PeriodPicker) | **Not done** (PWAInstallButton, ProfilePicker, ProfileSwitcher, Layout, PointsHistoryDialog / PeriodPicker are other packages'). | - |
| Minor 9: dead code, duplicate names | **Done.** `TuitionRow` and `lessonDay` removed (grep of src/, scripts/, preview/ found no caller); 13 dead copy keys removed (`week.attended`, `week.attendedOne`, `week.nothing`, `week.nothingMaybe`, `week.noMarks`, `att.period`, `att.periodRows`, `lesson.approved`, `home.failedBody`, `home.noChildrenBody`, `week.lessonNote`, `sec.pages`, `sec.pagesFact`; each grepped to zero readers); the band no longer repeats the article's `aria-label`. `Part` vs `Section` eyebrow: lead (primitive). | `NeedsYouCard.tsx`, `ChildPortrait.tsx`, `family.ts` |
| Minor 10: next lesson; class-notes policy | **Not done** (a new read / a policy): lead. | - |
| Vietnamese under remaining English-only strings in these files | **Done** where found: the family nav's landmark label (`Family · Gia đình`), the portrait aside's label, the "Elsewhere" row notes now stacked like every other pair. | `FamilyNav.tsx`, `ChildPortrait.tsx` |
| F4 / Major 2 | **Not changed, as ruled** (see Owner decisions). | - |

### Reads changed (before -> after)
None. The skeleton looks at the shell's cached roster (`queryClient.getQueryData`), which makes no request.

### Writes and auth calls
`git diff d6a3f30e -- src` read in full for these files: no write, rpc, edge-function or auth call added, removed or changed. No storage key added.

### Strings added / changed (English / Vietnamese draft)
Added `att.mayBeShortBand`, `att.mayBeShortUnread`, `att.drawnNewest`; changed `week.s.one`, `sec.lessonFact`. All `draft: true`.

### Owner decisions
- **Homework visit from a family login (R4 Major 2).** Since round 4 the family home selects its first child when none is chosen. So a parent's first tap on Homework (the bar, or the portrait's row) opens `/student/assignments` for that child, and that page records a homework visit: the child gets a check-in and a streak day although the parent, not the child, opened it. Some families share one login with the child, so only the owner can say whether a family login's visit should count. If it should not, `StudentAssignments.tsx` records the visit only for a student login (not this package's file).
- Whether to verify on live that no `lesson_overviews` row published before teacher approval existed is still shown (R4 Minor 1).

### Needs the lead
- `ATT_COLUMNS` + `marked_by` (or a live check) for the placeholder Present (F2).
- `scripts/familyWeekSentence.test.ts`: one case per branch, `mayBeShort` x {0,1,2+}, `marks: null`, and the two causes in the band and the list.
- `Section` with an eyebrow slot (then `Part` goes); PeriodPicker bilingual 44 px; Install control; picker initials; "Home" in Vietnamese.
- Preview fixtures: (a) a child with an ended enrolment (band caveat "may not be counted here", register caveat "this list"); (b) the per-child path with the enrolments read failing ("could not check" in both places); (c) a child with more than 16 marks in 30 days ("The newest 16 are drawn below."); (d) loading with a 2-child shell roster cached (tab row held); (e) one held lesson this week ("This week so far, ...").
