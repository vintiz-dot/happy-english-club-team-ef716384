Where I am / next step: built and committed; waiting for the lead's type-check, render and review. Written, not run.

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
