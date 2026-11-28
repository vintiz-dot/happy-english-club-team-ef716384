# R2-FAMILY-HOME: independent second review of the family home and the child's learning portrait

Reviewer: independent, read-only, did not build this and did not write R1. Code read on HEAD `d534c16c` (contains `aurelia/fam-home-r2` 75f4dae3, `aurelia/fam-shell`, `aurelia/navigation-r2`); the family files in scope are identical to `aurelia/fam-home-r2` except `FamilyNav.tsx` and the FAM-SHELL keys added to `src/lib/copy/family.ts`. Corrective diff read: `git diff 15bcf479 aurelia/fam-home-r2 -- src/ scripts/`. Schema and policies from `src/integrations/supabase/types.ts` and `supabase/migrations/` only; no database or network was queried. Screenshots: `scratchpad/aurelia/review/r2/family-home-{375,1280,dark-375,onechild-1280,error-375,empty-375}.png` (the 375 captures are 520 px wide with a 375 px content column at x 73-448, 1:1). Motion judged from code, not seen. The family navigation is not re-scored.

## 1. Verdicts

- Family home: 77/100 - NEEDS REFINEMENT (was 57)
- The child's learning portrait: 74/100 - NEEDS REFINEMENT (was 59)

The blocker is fixed: the register query is valid PostgREST against the real schema and will succeed. What keeps both below 95: the register still states something untrue every lesson day (today's not-yet-held lesson counts as attended, from its seeded "Present" placeholder), the register can come back silently short under the sessions policy, the portrait's one drill-down (points history) is still largely English with an English month inside a Vietnamese line, and Major 4 (Homework awards the child a point) is still open on the owner's desk.

## 2. Scores

### Family home (`src/pages/FamilyDashboard.tsx`, `NeedsYouCard.tsx` UnreadAlert / TuitionRow, `FamilyAssistant.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One quiet greeting line, then the child (family-home-375.png y 90-300); calm paper, one display line. Small faults: the tuition row's hairlines curl at both ends (`rounded-hec-md border-y`, 375 y 535/612, 1280 x 1010), and at 1280 the right column is empty from y 880 to 1400. |
| Information hierarchy and usability | 15 | 4 | 12 | At 375 x 812 the first screen is greeting, tabs, the child's name, level line, "This week" (two facts), tuition, and "The latest lesson" heading (r2rev crop y 0-700). Tuition sits between "This week" and the lesson, splitting the report, but quietly. |
| Animation and interaction (from code) | 15 | 4 | 12 | Tab cross-fade opacity only, `motionDur.tab`, none at "off" (`FamilyDashboard.tsx:496-500`); the OS reduced-motion setting locks "off" (`fx/motion.ts:168`); Welcome once a day; nothing replays on refetch. Not seen. |
| Functional completeness | 15 | 3 | 9 | The register read now works (blocker fixed), but today's later lesson counts as attended (Major 1) and marks in a class with an `end_date` vanish without a failure (Major 2); the empty state still has no way to reach the school. |
| Navigation and discoverability | 10 | 4 | 8 | One assistant door now: `Layout.tsx:231` hides the floating launcher on `/family/dashboard` (T11 r2, in HEAD; the r2 screenshots predate it and still show the bubble). Homework still one tap to a page that writes a point (Major 4, owner). |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow at 375, full names wrap, tabs fit; the badge "Class note, checked by the teacher · Ghi chú của lớp..." becomes a two-line pill at 375 (y 740-790). |
| Accessibility | 7 | 4 | 5.6 | h1 (greeting + sr-only "Family home") > h2 name > h3 parts; unread alert `role="status"`; 44 px targets; bilingual retry labels. |
| Performance (from code) | 5 | 4 | 4 | Points dialog and recharts now `React.lazy` (`:57-59`); batched reads; still requests `student_learning_profiles`, which is blanked (`:155`, `:216`). |
| Design consistency | 5 | 4 | 4 | Aurelia states, Surface and Section throughout; same retry wording everywhere. |
| **Total** | | | **77.0** | Home bar is 95, no category under 4: not met (Functional 3). |

### The child's learning portrait (`family/portrait/*`, `ThisWeek.tsx`, `ChildMore.tsx`, `PointsHistoryDialog.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The band now reads as the report's cover: 56/80 px avatar, name in display serif, level badge with date (family-home-onechild-1280.png y 230-315); lesson and points card share a top edge (y 560). Initials "LM" for Lê Minh Khôi take family + middle name, not the name a parent uses. |
| Information hierarchy and usability | 15 | 4 | 12 | Order: name, level, this week, lesson, attendance, homework, points, reports, earlier notes. On a phone, points and reports still come after Homework (375 y 1720-2050). |
| Animation and interaction (from code) | 15 | 4 | 12 | Disclosure + chevron with `motion-reduce:transition-none` (`ChildMore.tsx:54`); view-transition carry only on the reports link; DataReveal once in the dialog. |
| Functional completeness | 15 | 3 | 9 | Register truth (Majors 1-2); latest lesson now scoped to current enrolment (fixed); points failure honest. |
| Navigation and discoverability | 10 | 3 | 6 | Reports carry, earlier notes in place; the Homework link still awards the child a daily point when a parent opens it (`StudentAssignments.tsx:20-23`, R1 Major 4 open). |
| Responsive behaviour | 8 | 4 | 6.4 | Rows for 1-3 marks, strip for more, both fit 375; attendance rows put a wide gap between the date and the mark (`w-28` word column), acceptable. |
| Accessibility | 7 | 4 | 5.6 | Each mark: icon + word (visible in rows; sr-only date and word in the strip); Absent carries its word under the mark; `<time>` on dates. |
| Performance (from code) | 5 | 4 | 4 | Fetches nothing itself; inactive tabs unmounted. |
| Design consistency | 5 | 3 | 3 | The strip's dates and its "Absent" word are English only, and the points dialog is mostly English with an English month in a Vietnamese line (Major 3). |
| **Total** | | | **74.0** | |

## 3. R1 findings: status

| R1 finding | Status | Evidence |
|---|---|---|
| Blocker 1 register reads a missing `date` column | **Fixed** (with residual truth issues, Majors 1-2 below) | `FamilyDashboard.tsx:146` `status, sessions!inner(date, status)`, filters `:165-167` and `:222-224`; `registerRows` `:118-127`. See Verified (a). |
| Major 2 latest lesson from a left class | **Fixed in the page; policy still open (lead)** | Enrolments with dates `:169`, `:225`; notes asked only for classes covered today (`currentClassIds` `:135-137`) and kept only inside an enrolment (`notesInEnrolment` `:140-144`); test `familyDashboardBatch.test.ts:247-264`. The policy `family_read_children_lesson_overviews` still lets a family read a left class's notes directly; no migration in this round. |
| Major 3 tuition outweighs the child | **Fixed** | Headline and description gone; tuition is a quiet row (`NeedsYouCard.tsx:83-102`); family-home-375.png: child's name at y 217, "This week" at y 320, lesson heading at y 657, all within 812. |
| Major 4 Homework awards a point | **Not fixed (owner decision, excluded)** | `StudentAssignments.tsx:20-23` unchanged. Still costs the portrait a point in Navigation. |
| Major 5 two "levels" | **Fixed** | `portrait.pointsLevel` "Points level {level}" / "Cấp điểm thưởng {level}" in the Stat hint (`ChildPortrait.tsx:301`); onechild-1280 y 715. |
| Major 6 weak header, aside low | **Fixed** | Band `ChildPortrait.tsx:197-216`; Split starts right after; 1280 lesson and points tops align (y 570). |
| Major 7 English-only controls, English dates in Vietnamese | **Partly fixed** | Fixed on the home and portrait: badge, read more, assistant button, unit, "See every award", retry, "Lesson", "Practice at home"; numeric Vietnamese dates (`familyDates.ts`). Not fixed: the strip's date labels and the "Absent" under-mark word (`AttendanceStrip.tsx:119-127`), and most of `PointsHistoryDialog.tsx` (Major 3). |
| Minor 8 card changes with the tab | **Fixed** | `UnreadAlert` inside the selected child's portrait (`FamilyDashboard.tsx:426`). Not seen: no capture with unread messages. |
| Minor 9 note date wording | **Fixed** | `week.lessonNote` "There is a note from the lesson on {date}." |
| Minor 10 failure blames the connection | **Fixed** | `home.failedBody`; family-home-error-375.png y 255-300. |
| Minor 11 points fallback | **Fixed** | `withPoints` no key -> `pointsFailed` (`:362-366`). |
| Minor 12 one-mark strip, Absent word | **Fixed** (Vietnamese of the under-mark word missing, Minor 4) | rows at <= 3 marks (375 y 1180-1290); strip with "Absent" under the mark (onechild-1280 y 1098); singular keys. |
| Minor 13 two assistant doors | **Fixed in HEAD by the shell** (`Layout.tsx:231`, commit 3422ee92) | The r2 screenshots were taken before that merge and still show the bubble. |
| Minor 14 More sheet not modal | Not re-scored (navigation round) | |
| Minor 15 orphan "in" | **Fixed** | `text-balance` (`ChildPortrait.tsx:279`); 375 y 1500-1540 breaks "What is due and / what was handed in". |
| Minor 15 "More about {name}" | **Fixed** | "Earlier lesson notes". |
| Minor 15 empty state has no action | **Not fixed** (reason given: no school contact in the app) | family-home-empty-375.png. Fix below (Minor 6). |
| Minor 15 recharts in home bundle | **Fixed** | `lazy` + `Suspense`. |
| Minor 15 Install button in dark | Shell; still a grey box in family-home-dark-375.png top | Not this package. |
| R1 c3 "marked" missing in the week line | **Fixed** | `week.attended`. |
| R1 d badge wording | **Fixed** | "Class note, checked by the teacher". |
| R1 a: dead `student_learning_profiles` request | **Not fixed** | Still requested (`:155`, `:216`), blanked by `withApprovedLevels`. |

## 4. Findings (most severe first)

**[Major] 1. Today's lesson counts as attended before it is held, every lesson day**
- Evidence: the read stops at `lte("sessions.date", today)` (`FamilyDashboard.tsx:166`, `:223`) and `registerRows` keeps `s.date <= today` (`:123`). Placeholder marks are seeded as `Present`, `marked_by NULL` for every lesson in a range when lessons are scheduled (`supabase/migrations/20251013205052_...sql:11-19`, `20251023141128_...sql:78-84`; `supabase/AGENTS.md:7`). So at 09:00 on a day with a 17:30 lesson, the portrait shows that lesson as "Present", "This week's register: 3 of 3 marked lessons attended", and the rows view lists it with a green tick. The test enshrines it: `scripts/familyDashboardBatch.test.ts:227` `mark("s0", 0, "Late"), // today: counts`.
- Why it matters: a parent whose child is about to miss today's lesson is told the child attended it; it is the one figure on the page that is wrong by construction, and it is wrong on every lesson day.
- Fix: select the lesson's times (`sessions!inner(date, status, start_time, end_time)`), compute the Hanoi now (`HH:MM` from the same `now + 7h`), and in `registerRows` drop a row when `s.date === today && s.end_time > nowHanoiTime` (both paths share it). Change the test: a today lesson that ended before `NOW` (12:00 Hanoi) counts, one ending at 18:00 does not, in both paths. Optional, worth a lead decision: a past row with `marked_by` NULL and status Present is a placeholder no person confirmed; consider showing "Not marked yet" for it rather than Present. Files: `src/pages/FamilyDashboard.tsx`, `scripts/familyDashboardBatch.test.ts`.

**[Major] 2. The register silently loses every mark of a class whose enrolment has an end date**
- Evidence: the inner embed needs the family to SELECT the session. The only family path is "Enrolled or teaching users view sessions" (`20260711235255_...sql:13-20`) through `is_student_enrolled_in_class`, which requires `e.end_date IS NULL` (`20260515144649_...sql:32-50`). A child who moved class within the last 30 days loses the old class's marks (including Absences); a child whose current enrolment has a planned `end_date` (an `end_enrollment` with a future effective date) loses all of them, and the page then says "No register marks in the last 30 days". RLS on the embed is not an error, so no ErrorState appears.
- Why it matters: an empty or short register presented as complete, the "failed read looks like nothing here" pattern the brief forbids.
- Fix (lead, policy): a new migration giving families a date-aware read of sessions for their children's enrolments (session date between `start_date` and `coalesce(end_date, 'infinity')`), e.g. `is_family_student`-style helper per student rather than "enrolled with no end date". Page side, until then: read `attendance` rows without the inner join (`student_id, status, session_id`) and the sessions separately; when a row's session is not readable, say "Some lessons in this period could not be shown" instead of counting fewer. Files: new migration (lead); `src/pages/FamilyDashboard.tsx`.

**[Major] 3. The points history (the portrait's one drill-down) is still mostly English, and its Vietnamese line carries an English month**
- Evidence: `PointsHistoryDialog.tsx:144` title English only; `:173-174` "{label}: N points from N awards" English; `:77` chart summary English with `D MMMM`; `:85-86`, `:95` chart title, unit, tooltip English; `:71` week labels `D MMM`; `:192` category labels English; `PeriodPicker` English. `:168` the Vietnamese empty line fills `{period}` with the server label, which is `to_char(a, 'FMMonth YYYY')` or "Week of DD Mon YYYY" (`20261117120000_leaderboard_engine.sql:130-134`): "Không có điểm thưởng trong November 2026".
- Why it matters: the parent reading Vietnamese loses the page they reach from "See every award · Xem tất cả điểm thưởng"; check (g) fails.
- Fix: title via `FamilyBi k="points.title"`; add keys for the total line and the chart summary with en/vi; format the period for the Vietnamese line from `from_date`/`to_date` ("tháng 11/2026", "tuần từ 23/11/2026") instead of the server label; week labels `dd/MM` in the Vietnamese tooltip. File: `src/components/student/PointsHistoryDialog.tsx`, `src/lib/copy/family.ts`.

**[Major] 4. (carried, owner) Opening Homework from the portrait gives the child a point and a streak day**
- Evidence: `src/pages/StudentAssignments.tsx:20-23`. Unchanged; listed so it is not lost. Not this package's file.

**[Minor] 1. The test's fake ignores the select string, so the original class of bug (a column that does not exist) would still pass**
- Evidence: `familyDashboardBatch.test.ts:67` `select() { return this; }`. The new cases would fail if `.gte("date")` came back (marks drop to 0 and `:162`, `:174`, `:239` fail), so the regression itself is covered; a misspelt embed or column is not.
- Fix: record the select string and assert, for `attendance`, that every top-level column is in types.ts `attendance.Row` and the embed is `sessions!inner(...)` with columns from `sessions.Row` (parse `src/integrations/supabase/types.ts` as the chat-assistant suite does). File: `scripts/familyDashboardBatch.test.ts`.

**[Minor] 2. "This week" uses the device clock, the register uses Hanoi's**
- Evidence: `ThisWeek.tsx:32`, `:46` `dayjs()` (local) while `fetchChildren` uses Hanoi days; `src/lib/date.ts` sets a default zone that `dayjs()` without `.tz()` does not use. A parent abroad (or a phone set to another zone) can see Monday's lesson outside "this week" for hours.
- Fix: `dayjs().tz()` / `todayKey()` for the week anchor. File: `src/components/family/ThisWeek.tsx`.

**[Minor] 3. The level date can be a day off**
- Evidence: `familyDates.calendar` slices the first 10 characters of `assessed_at`, a UTC timestamp (`familyDates.ts:10`); an assessment saved 00:00-06:59 Hanoi shows the previous day.
- Fix: for timestamps, format through `dayjs(ts).tz()` before slicing. File: `familyDates.ts`.

**[Minor] 4. The strip's dates and its Absent word have no Vietnamese**
- Evidence: `AttendanceStrip.tsx:119-121` `shortEn` only, `:123-127` "Absent" only (onechild-1280 y 1077-1098).
- Fix: the date as "7 Nov" over "7/11" (`shortVi`, caption, faint) and "Absent" over "Vắng mặt". File: `AttendanceStrip.tsx`.

**[Minor] 5. Craft**
- Tuition row hairlines curl at both ends: `NeedsYouCard.tsx:88` `rounded-hec-md border-y`; drop the radius (keep it only on the hover background via an inner span) or use `rounded-none`.
- At 1280 the aside ends at y ~880 beside a column that runs to 1400 (family-home-1280.png): make the aside `lg:sticky lg:top-24` so points and reports stay beside the reading.
- Two-line pill at 375 for the note badge (375 y 740-790): at < sm put the Vietnamese on its own caption line under the badge, keep the pill one line.
- Initials "LM" for Lê Minh Khôi: use the given name's initial (last word) for Vietnamese names, e.g. "K", or first + last.

**[Minor] 6. "No children linked" still has no next step**
- Evidence: family-home-empty-375.png. The app holds no school contact, so a link cannot be invented; but the page can offer the one action it has: a "Sign out" / "Switch account" button (a parent signed in with the child's or wrong login is the common cause). File: `FamilyDashboard.tsx` (or ask the owner for the office's Zalo/phone and put it in the copy module).

**[Minor] 7. (carried) Class notes may name other children**
- Evidence: fixture note on Bảo Châu's portrait "Khôi spoke clearly..." (375 y 887). Class-level text reaches every family of the class; the teacher's approval is the only gate. No change needed in code; the teacher-facing approval screen should say "every family in this class will read this".

**[Minor] 8. The dead `student_learning_profiles` request is still made** (`FamilyDashboard.tsx:155`, `:216`): remove both requests and the `cefr`/`journey` reads from fetchChildren (keep the fields `null`); the test's "untouched fields" case then compares the remaining fields.

## 5. Verified in code

**(a) The register read: yes, it will succeed; two truth gaps remain (Majors 1-2).**
- Embed: `attendance.Relationships` has exactly one FK to `sessions` (`attendance_session_id_fkey`, types.ts:311-318), so `sessions!inner(date, status)` is unambiguous; `sessions.Row` has `date: string` and `status: session_status` (types.ts sessions; enum `"Scheduled" | "Held" | "Canceled"`, :6793), so the spelling `Canceled` matches.
- Filters: `.gte("sessions.date", since).lte("sessions.date", today).neq("sessions.status", "Canceled")` is supabase-js's form for filtering an embedded resource (`sessions.date=gte...`); with `!inner` it removes the parent rows, which is what is wanted. Without `!inner` it would only null the embed; `registerRows` drops a null embed anyway (`:122`), so the rule holds either way.
- Same rule in both paths: `ATT_COLUMNS` and the identical filter chain at `:162-167` (per child) and `:218-224` (batched), and both map through `registerRows` (`:187`, `:279`). Test `:223-245` runs both.
- Future and cancelled: a later date or a cancelled lesson cannot count (DB filter + `registerRows`). A lesson LATER TODAY can (Major 1).
- Hanoi today: `hanoiDay` = `new Date(now + 7h - n days).toISOString().slice(0,10)` (`:108-110`), correct for UTC+7 with no DST; `since` = today - 30.
- Failed read: batched error -> per-child fallback; per-child `att.error` -> `null` extras -> `attendanceFailed` -> ErrorState with Retry (`ChildPortrait.tsx:266-267`), and ThisWeek says nothing (`ThisWeek.tsx:60`). Test `:211-221`. An RLS-hidden session is not an error and is not caught (Major 2).
- Would it succeed against the real schema: yes; the family can read attendance (`can_view_student`) and sessions of classes with an open-ended current enrolment.

**(b) The latest lesson can no longer come from a left class: yes (page).** Notes are requested only for classes covered today and kept only inside an enrolment of that class (`:135-144`, `:173-185`, `:254-276`). `.limit(3)` is applied before the in-enrolment filter, so a child may see fewer than three notes; harmless. The policy still allows a direct read (lead).

**(c) Test rows have the real shape and would catch the bug: yes, with one gap.** `mark()` builds `{ id, session_id, student_id, status, notes, marked_at, marked_by, sessions: { date, status } }` with no `date` (`:104-107`); enrolments carry `start_date`/`end_date`; the fake resolves dotted filters on the embed (`:61`, `:68-72`) and drops a mark without its session (`:81`). Reverting to `.gte("date", ...)` makes `attendance.total` 0 and fails `:162`, `:174`, `:239`. The original-read comparison asserts the old bug (`:173`). Gap: the select string is never checked (Minor 1), and `:227` asserts the wrong behaviour for a lesson later today (Major 1).

**(d) No tuition function: yes.** No `functions.invoke`, `calculate-tuition` or tuition hook in `FamilyDashboard.tsx` or `components/family/**` outside `tuition/`; the only rpc is `student_points_summary`. `TuitionRow` is a plain link with no amount.

**(e) Nothing staff-only, AI-draft or unapproved shown: yes.** Reads: `students`, `student_points` + `student_points_summary`, `attendance` + `sessions(date, status)`, `enrollments` (class and dates; `class_id` stripped before the portrait, test `:263`), `lesson_overviews` (teacher-written or teacher-approved), `cefr_assessments` (published only), the bell cache. `student_learning_profiles` is still requested but blanked (Minor 8). No speaking seconds, `video_analyses`, drafts or `teacher_notes`. The assistant opens only behind the button with the AI label in words.

**(f) Every figure from rows read, true on failure or nothing: partly.** Count sentences, "This week", rows and strip all come from the register rows; points from the rpc with `pointsFailed` on failure or a missing key; level from `cefr_assessments` with `levelFailed`; empty states say what was read ("No register marks in the last 30 days", "No approved level yet", "No lesson note yet"). Untrue cases: a lesson later today counted (Major 1); a register short or empty because sessions are not readable, shown as complete (Major 2); "This week" on the device's week (Minor 2).

**(g) Vietnamese everywhere, no English month in a Vietnamese line: no.** Home and portrait: yes, with numeric Vietnamese dates through `familyDates.ts` (`dayVi`, `longVi`) and `viVars` (`ThisWeek.tsx:51-56`). Missing: the strip's dates and Absent word (Minor 4); most of the points dialog, and its Vietnamese empty line inserts "November 2026" / "Week of 23 Nov 2026" from the server (Major 3). Layout's "Family Dashboard" title is the shell's.

## 6. Fresh look

- Phone, first screen: it now belongs to the child. A parent sees the name large, whether there is an approved level, two plain facts about this week, the tuition link, and the start of the latest lesson (family-home-375.png y 0-812). That is the right answer to "how is my child doing".
- Does it feel like a personal report: much closer. The lesson with its date, the teacher-checked badge and "Practice at home" reads like a teacher wrote to me; the band is a cover. What still reads like a form: the long run of equal "serif title + Vietnamese caption + hairline" sections after the lesson, and the 1280 aside stopping half way.
- Portrait band: good. "No approved level yet" is honest and calm; with a level, badge + "Approved on 9 November 2026 / 09/11/2026" is clear.
- One-child layout (onechild-1280): the strongest view; the strip with Absent's word under the mark is right.
- Error and empty: the whole-page failure is calm, bilingual and has Retry (error-375); the empty state is clear but has no next step. Per-part failures (register, notes, points, level) and the loading skeleton were not captured.
- Dark (dark-375): nothing vanishes or glows; contrast holds; the shell's Install button is a grey box.
- New and wrong: Majors 1-3 above.

## 7. What is genuinely good and must not be lost

- The register through its lesson, the same rule twice (DB filter and `registerRows`), and a failed read kept as `null` rather than 0 of 0.
- Notes only from current enrolments, checked against the enrolment's dates.
- The child leads the page; tuition is a quiet link with no amount; no tuition function anywhere.
- The unread alert only when unread messages are known, with the selected child.
- "Points level" named as such; the approved CEFR level is the only "level" on the band.
- Numeric Vietnamese dates (`familyDates.ts`) and `FamilyBi viVars`: a clean, reusable rule.
- Rows for few marks, strip for many, Absent with its word on the mark.
- The test file's real-shaped rows and its regression cases.

## 8. Could not judge

- Motion (reduced motion forced): from code only.
- The unread alert, per-part error states and the loading skeleton: no capture (the preview errors only `students`).
- The screenshots predate HEAD's shell change hiding the floating launcher on this page; the one-door state is verified in code, not seen.
- How often enrolments carry a future `end_date` in live data (sizes Major 2); no database was queried.
- Vietnamese quality (all keys are `draft: true`).
