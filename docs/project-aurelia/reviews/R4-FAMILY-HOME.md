# R4-FAMILY-HOME: independent fourth review of the family home, the child's learning portrait and the family navigation

Reviewer: independent, read-only; did not build this and did not write R1-R3. Code read on HEAD `4da6537d` (contains the round 4 merge `eb089ef1`). Round diff read: `git diff eb089ef1^1 eb089ef1 -- src` (10 files). Package against base: `git diff a553c4d7 HEAD -- src/pages/FamilyDashboard.tsx src/components/family`. Shell files changed since R3 (`ProfilePicker.tsx`, `ProfileSwitcher.tsx`, `Layout.tsx`) were read with `git diff f457b799 HEAD`. Schema and policies from `src/integrations/supabase/types.ts` and `supabase/migrations/` only; no database was queried, nothing was run.

Screenshots (made-up data, reduced motion forced): `scratchpad/aurelia/review/r4/h-family-{1280,375,dark-375,error-375,loading-375}.png`. The 375 captures are 520 px wide with the 375 px column at x 73-448 (1:1); y values below are image pixels. Older `../w/h-family-empty-375.png` and `h-family-onechild-1280.png` predate round 4 and were NOT used for any round 4 judgement. **Motion judged from code, not seen.**

## 1. Verdicts

- Family home: 80/100 - NEEDS REFINEMENT (57 -> 77 -> 80 -> 80)
- The child's learning portrait: 79/100 - NEEDS REFINEMENT (59 -> 74 -> 78 -> 79)
- Family navigation: 77/100 - NEEDS REFINEMENT (75 -> 77 -> 77)

Round 4 fixed both R3 Majors it could (the band now uses the same "shown" framing as the register; the home now selects the child it shows) and most of the R3 craft list. The page is honest and calm. It is not at 95: every category is still "excellent, not exceptional", the portrait's Navigation and the navigation's Functional completeness stay at 3 on the owner's Homework-point decision (which round 4 makes fire MORE often, Major 2), and two new truth problems are in the copy (Major 1, Minor 1).

## 2. Scores

### Family home (`src/pages/FamilyDashboard.tsx`, greeting, tabs, page states, `FamilyAssistant.tsx`, `PortraitSkeleton.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | At 1280 the band is now two columns (who / this week, hairline between, h-family-1280 y 300-505), no empty right half; calm paper, one brass rule. Still: the header's native `<install>` element is unstyled English "Install" 12 px above the bell's line, a grey box in dark (375 / dark-375 y 8-28; 1280 x 1100-1170 y 12-30). |
| Information hierarchy and usability | 15 | 4 | 12 | First screen at 375 x 812: greeting, tabs, name, level line, a true sentence about the child's week, then the lesson title (375 y 80-680). The band's second sentence and the lesson's fact line say the same thing 120 px apart ("A class note from the lesson on Sun 29 Nov is below." / "A class note from the lesson on Sun 29 Nov, checked by the teacher.", 375 y 505-575 and 705-740); no next lesson (H1.5). |
| Animation and interaction (from code) | 15 | 4 | 12 | One arrival motion: the band's `Welcome` (once a Hanoi day per person, `Arrive.tsx:44-63`, 600 ms budget, opacity/scale/8 px rise, calm and off handled); `Page enter={false}`; the tab cross-fade only after a user switch (`FamilyDashboard.tsx:555-559`); nothing replays on refetch. Correct and restrained, not more. |
| Functional completeness | 15 | 4 | 12 | Auto-select works and is safe (verified c); the register read is right (verified a); failures are shown, not zeroed. But the failure bodies assert what the page cannot know ("Nothing is wrong with your children's records", error-375 y 240-330; Major 1), and the band's "Châu attended" can rest on an untouched placeholder (Minor 3). |
| Navigation and discoverability | 10 | 4 | 8 | The next tap from the home no longer asks "Who is this for?"; one assistant door (`Layout.tsx:231`); bottom bar clears content. |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow at 375; names wrap (`NAME`); bilingual pairs do not collide. The skeleton has no tabs row, so for 2+ children everything drops ~60 px when data arrives (loading-375 vs 375 y 120-170; Minor 5). |
| Accessibility | 7 | 4 | 5.6 | h1 greeting (+ sr-only "Family home") > h2 child > h3 parts; skeleton `role="status"` with a bilingual label; 44 px rows. Two regions carry the same name (`article` and band `section` both `aria-label={child.full_name}`, `ChildPortrait.tsx:316`, `:470`). |
| Performance (from code) | 5 | 4 | 4 | Level and points now run together (`FamilyDashboard.tsx:407-414`); dialog and recharts lazy. They need only the ids, so they could start with the attendance batch instead of after the lesson-notes step: still students -> batch -> notes -> level/points. |
| Design consistency | 5 | 4 | 4 | Aurelia states throughout; but the portrait's `Part` is a local re-implementation of `Section` (eyebrow, heading, hairline), and the "Elsewhere" row notes put Vietnamese inline after "·" while every other pair stacks (1280 y 1100-1125). |
| **Total** | | | **80.0** | Bar 95: not met. Category floor (4) met. |

### The child's learning portrait (`family/portrait/ChildPortrait.tsx`, `AttendanceStrip.tsx`, `ThisWeek.tsx`, `weekSentence.ts`, `ChildMore.tsx`, `familyDates.ts`, `PointsHistoryDialog.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | A real ladder now: display name > h1-size lesson title > h2 Attendance > h3 aside; the practice well with its brass edge (375 y 925-1035) is the right weight. At 1280 the attendance rows fill ~280 of a 750 px column with the rest empty (1280 y 1160-1260), and the aside's "Elsewhere" block is four text levels (eyebrow, heading, Vietnamese, fact sentence) for three links (1280 y 845-1010). |
| Information hierarchy and usability | 15 | 4 | 12 | Each part: eyebrow, heading, one sentence, content; attendance count before the marks (375 y 1215-1275); rows and strip both oldest first. The note sentence is said twice (above). |
| Animation and interaction (from code) | 15 | 4 | 12 | Disclosure for earlier notes; carry only on the reports link (`flushSync` then navigate); the one `DataReveal` stays in the dialog. Nothing in the portrait animates on its own. |
| Functional completeness | 15 | 4 | 12 | `registerFraming` is the one rule for band and register (verified b). Residuals: the caveat says "from this list" under a sentence that is not a list, and names a left class when the real cause is a failed enrolments read (Minor 2); "shown" is said over a strip that draws only 16 of the counted marks (Minor 4); placeholder Present (Minor 3). |
| Navigation and discoverability | 10 | 3 | 6 | The Homework row (`ChildPortrait.tsx:452`) still gives the child a point and a streak day when a parent opens it (`StudentAssignments.tsx:20-23`, owner decision), and with the auto-select it now does so on the first tap for a 2-child family too (Major 2). |
| Responsive behaviour | 8 | 4 | 6.4 | Rows fit 375 with the date column 112 px; strip wraps; the points dialog's period radios are still 36 px (`PeriodPicker`, unchanged). |
| Accessibility | 7 | 4 | 5.6 | Every mark: icon, tone, word (rows visible, strip sr-only in both languages); `<time>` on dates; Absent keeps its word. |
| Performance (from code) | 5 | 5 | 5 | Fetches nothing; inactive tabs unmounted; dialog lazy; the sentence is a pure function of rows already held. |
| Design consistency | 5 | 4 | 4 | Points dialog period picker still English (Week / Month / Term / All time, "November 2026"); `Part` duplicates `Section`. |
| **Total** | | | **79.0** | Bar 95: not met. Category floor: NOT met (Navigation 3). |

### Family navigation (`FamilyNav.tsx`, `navSections.ts` FAMILY_NAV, `Layout.tsx` family branch, `ProfilePicker.tsx`, `ProfileSwitcher.tsx`, `PWAInstallButton.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Bar of five bilingual items with one brass mark (375 y 1420-1500); md row with brass underline (1280 y 70-127). The `<install>` element is still unstyled English and a grey box in dark (dark-375 y 8-28; `PWAInstallButton.tsx:78-88`). |
| Information hierarchy and usability | 15 | 4 | 12 | Home / Schedule / Homework / Reports / More at 375; Tuition in the row from md. |
| Animation and interaction (from code) | 15 | 4 | 12 | Colour transitions; Radix sheet; picker `animate-hec-in`. |
| Functional completeness | 15 | 3 | 9 | Fixed: the home selects its child, the picker now has "Back to the family home" and Escape for a family login (`ProfilePicker.tsx:107-169`). Held: Homework writes a point for the child (owner), now on the first tap (Major 2); the switcher trigger still falls back to English "Choose a child" (`ProfileSwitcher.tsx:79-87`). |
| Navigation and discoverability | 10 | 4 | 8 | `aria-current`; "Viewing: {name}" now has a value after the first home visit (it reads `studentId`, `FamilyNav.tsx:57-70`). |
| Responsive behaviour | 8 | 4 | 6.4 | Safe-area padding, 44 px items, main padded above the bar. |
| Accessibility | 7 | 4 | 5.6 | More is a Radix Sheet; picker is a labelled dialog focusing the first child, the way out after the list. |
| Performance (from code) | 5 | 4 | 4 | One cached roster (`loadMyStudents`) for switcher, picker and nav; the home reads its own roster separately (`students` by RLS), a second students request on the home. |
| Design consistency | 5 | 4 | 4 | Picker initial is still the full name's first letter ("L" for both Lê children, `ProfilePicker.tsx:150`) while the portrait uses "C"/"K"; header title "Home" has no Vietnamese (1280 y 20). |
| **Total** | | | **77.0** | Bar 90: not met. Category floor: NOT met (Functional 3). |

## 3. R3 findings and their state

| R3 finding | State | Evidence |
|---|---|---|
| Major 1 band presents a possibly short register as complete | **Fixed** | `ThisWeek.tsx:44-49` passes `mayBeShort` to `weekSentence`; every 1+ mark branch switches to a "shown" key and the caveat renders under the sentence (`ThisWeek.tsx:68-75`); `AttendanceStrip.tsx:153-163` reads the same `registerFraming`. Not seen in a capture (no fixture child with an ended enrolment in r4). No test (Minor 6). |
| Major 2 home shows a child but does not select it | **Fixed** | Effect at `FamilyDashboard.tsx:451-460` (verified c). Side effect: Major 2 below. |
| Major 3 Homework gives a point (owner) | **Not fixed (owner)**, and now more frequent | `StudentAssignments.tsx:20-23` unchanged; see Major 2. |
| Minor 1 PeriodPicker English, 36 px radios | **Not fixed** (file owned elsewhere) | `PointsHistoryDialog.tsx` still uses `PeriodPicker` unchanged. |
| Minor 2 week fact clerical | **Fixed** | "This week Châu attended the lesson on Fri 27 Nov." / "Tuần này Châu đã đi học buổi T6 27/11." (375 y 415-485). |
| Minor 3 placeholder Present counted | **Not fixed**; now stated more strongly | `ATT_COLUMNS` (`FamilyDashboard.tsx:184`) still omits `marked_by`; the band now says "{name} attended" (Minor 3). |
| Minor 4 craft: band's empty half | **Fixed** | 1280 y 300-505, `lg:grid-cols-12` 7/5. |
| Minor 4 craft: Homework / Reports two forms | **Fixed** | one hairline list `PageRow` (`ChildPortrait.tsx:451-465`; 1280 y 1035-1330). |
| Minor 4 craft: rows newest first, strip oldest first | **Fixed** | rows now `shown.map` oldest first (`AttendanceStrip.tsx:187-188`; 375 y 1305-1400 Fri 20 then Fri 27). |
| Minor 4 craft: skeleton not band-shaped | **Fixed, partly** | band-shaped (loading-375 y 125-420); no tabs row (Minor 5). |
| Minor 4 craft: Install control | **Not fixed** | all r4 captures y 8-28. |
| Minor 5 note dated today, lesson not held | **No change** (fixture: `preview/visual-ux/fixtures.ts:246` `lesson_date: day(0)`) | 375 y 515-575. |
| Minor 6 picker initials / switcher fallback / "Home" | **Partly**: switcher menu now has a bilingual label (`ProfileSwitcher.tsx:93-98`); trigger fallback, picker initial, header title unchanged | `ProfileSwitcher.tsx:86`, `ProfilePicker.tsx:150`, 1280 y 20. |
| Minor 7 next lesson | **Not done** | status says a new sessions read is needed. |
| Minor 8 class-notes policy | **Open (lead)** | The note on Bảo Châu's portrait names "Khôi" (375 y 800-890): that text is the fixture's (`fixtures.ts:246`, class `cls-f1`), not the page's; the page faithfully shows the class note. The policy `family_read_children_lesson_overviews` (`20260730130000:47-57`) still has no date condition. |

## 4. Verified in code

**(a) The attendance read.**
- Date: `sessions.date`, through the embed `ATT_COLUMNS = "status, sessions!inner(date, status)"` (`FamilyDashboard.tsx:184`). `attendance.Row` has no `date` (types.ts:277-287), so the old `.gte("date", ...)` failure that gave 0 of 0 is gone; the filters are on the embed (`.gte("sessions.date", since).lte("sessions.date", today).eq("sessions.status", "Held")`, batched `:252-258`, per child `:195-201`). `since`/`today` are Hanoi calendar days (`hanoiDay`, `:127-129`), window 30 days back to today.
- Which lessons count: only lessons stored `Held`, dated inside the window. `registerRows` (`:137-146`) repeats the rule on what comes back (no lesson, not Held, or out of window = dropped). Present or Late = attended (`:231`, `:320`). Scheduled (with its seeded Present), cancelled and future lessons contribute nothing. Held lessons with no row for this child are invisible ("marked lessons" in the copy covers this).
- A failed read: batched path returns `null` on any error or a row-cap-length answer and falls back to per-child (`:261-263`); per child, `att.error` makes the extras' attendance `null` (`:235`), which the portrait renders as `ErrorState` "could not be loaded" with Retry (`ChildPortrait.tsx:405-406`) and the band says nothing about the register (`ThisWeek.tsx:46`, `marks: null`). Never 0 of 0.
- Residual: a lesson becomes Held when one child's mark is saved; another child's untouched placeholder (`marked_by NULL`, Present) then counts as attended (Minor 3). Attendance status is constrained to Present / Absent / Excused / Late (migration CHECK), so `markWords`' fallback (`weekSentence.ts:66`) is unreachable.

**(b) `registerFraming` and every branch of `weekSentence`.**
- "Shown" is said exactly when `mayBeShort === true` (`weekSentence.ts:48-51`). `mayBeShort` is `registerMayBeShort` (`FamilyDashboard.tsx:166-175`): an enrolment with an end date on or after `since`, started by today, with no open-ended enrolment in the same class; or (per-child path only) the enrolments read failed. That matches the sessions policy (any end date hides that class's lessons). Conservative, never false-complete.
- Branches, read one by one against the input (this week's Held rows, Mon-Sun Hanoi via `inHanoiWeek`, and the latest note's date only when in this week):
  - `marks === null` (read failed): no register line; only the note line if any; no caveat (`:124`). True.
  - 0 marks, complete: "No lessons have been marked for {name} yet this week." True (says marked, not held).
  - 0 marks, short: "No lessons to show for {name} yet this week." + caveat. True.
  - 1 mark attended, complete: "This week {name} attended the lesson on {day}." True for the row; but "the lesson" can read as "the week's only lesson" while a later lesson is still to come, and it drops the "so far" the 2+ branches keep. Wording, not a falsehood (Minor 7). Rests on Minor 3.
  - 1 mark not attended, complete: "This week the register for {day} marks {name} as absent / excused." True, and keeps the word Absent.
  - 1 mark, short: "{name} attended the one lesson shown for this week, on {day}." / "The one lesson shown ... marks {name} as ...". True.
  - 2+ marks, short: "{name} attended {a} of the {n} lessons shown for this week." True, including a = 0 and a = n.
  - 2 marks both attended / 3+ all / none / some, complete: "both lessons marked so far", "all {n} lessons marked so far", "none of the {n} lessons marked so far", "{a} of the {n} lessons marked so far". All true for the rows.
  - Note line: "A class note from the lesson on {day} is below." True (the note part follows the band at every width), but repeats the lesson fact line (Minor 7).
  - Nothing: `null`, no week block. True.
- The caveat itself is not fully true in two cases (Minor 2): in the band it says "from this list" (there is no list there); when the cause is a failed enrolments read it blames "a class your child has left". And the register summary says "{a} of the {n} marked lessons shown" while the strip draws only the newest 16 (`AttendanceStrip.tsx:127`, `:148`): over 16 marks, "shown" counts lessons that are not shown (Minor 4).

**(c) The auto-select effect (`FamilyDashboard.tsx:451-460`).**
- Override a parent's choice: no. It returns when `studentId` is set (valid or stale) and only runs after `isHydrated` (the provider sets the stored id and `isHydrated` in the same effect, `StudentProfileContext.tsx:20-24`, so there is no window where a stored choice reads as unset).
- Loop: no. A `useRef` makes it fire at most once per mount; `ProfilePicker` clears a stale id only inside `loadStudents`, which re-runs on `[user, role]` only, so the home's write does not re-trigger it. `setStudentId` is not memoised, so the effect's deps change every render, but the ref and the `studentId` guard make that harmless.
- A child the login may not see: no. `children` come from the caller's own RLS read of `students` (`fetchChildren`, `:331-335`), so the id is one this login reads. Caveat: the shell's roster is a different query (`families.primary_user_id` / `linked_user_id`, `useShellQueries.ts:45-75`); if the two ever disagree, the picker clears the id on its next load and the home does not re-select in that visit (ref): no loop, just the picker again. The route has no role guard, so an admin who opens `/family/dashboard` gets the first student in the school written to `selected_student_id`; harmless today, worth knowing.
- Stale stored id (another family's child on a shared phone): the home shows `children[0]` but the context keeps the stale id until the picker clears it; the guard is deliberate and the picker does clear it (once `user` and `role` are known, by which time hydration has run).

**(d) Nothing unapproved reaches the family from this page: yes.** Level: only `cefr_assessments` (published points only since 20261117151000), `cefr`/`journey` arrive null from `fetchChildren`. Notes: `lesson_overviews`, written for a lesson only by the teacher's approval since 20261117100000 / 20261117100100 (drafts in `class_transcripts.overview_draft`, staff only; edge functions only READ the table: `analyze-transcript/index.ts:632`, `transcribe-lesson-audio/index.ts:336`), so "checked by the teacher" (`sec.lessonFact`) is supported in code; whether 20261117100100 ran live is not checkable here. No `student_learning_profiles`, `video_analyses`, drafts, `teacher_notes` or speaking seconds. The assistant opens only behind its button and is labelled as AI in words (`FamilyAssistant.tsx`).

**(e) Money: no figure.** No `Money`, no `functions.invoke`, no `calculate-tuition`, no `invoices` read in `FamilyDashboard.tsx` or `components/family/**` outside `tuition/`. The only tuition presence is a link row "This month's tuition · Open to see this month's amount." (`ChildPortrait.tsx:464`); `TuitionRow` is no longer rendered. Points (`95`) are not money.

**(f) Vietnamese beneath English: yes for every school-written sentence on the home and portrait**, through `FamilyBi` / `familyCopy` pairs or explicit `lang="vi"` lines, with numeric Vietnamese dates ("T6 27/11", "CN 29/11"). Not bilingual: the teacher's own lesson title, note and practice text (content, correctly untouched); the header title "Home" and the native "Install" control (shell); the points dialog's `PeriodPicker` options; the switcher trigger's fallback "Choose a child". Inline vs stacked is inconsistent in the "Elsewhere" row notes. All family keys are `draft: true`: quality not judged.

## 5. Findings (most severe first)

**[Major] 1. The failure copy tells a parent something the page cannot know**
- Evidence: error-375 y 240-330, "Nothing is wrong with your children's records: this page could not read them just now. Nothing was changed." (`home.failedSafe`, `family.ts:191`, used at `FamilyDashboard.tsx:511`); and on every failed part "Nothing is wrong with {name}'s record: this page could not read it just now." (`err.recordSafe`, `family.ts:190`, `ChildPortrait.tsx:286`).
- Why it matters: the page knows only that a read failed. It cannot know the record is fine: a read can fail because a child was unlinked, a policy changed, or the very thing the parent worries about. The contract (rule 4) forbids fabricated reassurance; a parent who later finds a wrong bill or a missing register will remember being told "nothing is wrong". The R3 wording ("still there") was already a stretch; this is stronger.
- Fix: say only what is known. EN "We could not read {name}'s record just now. Nothing on this page has changed it. Try again in a moment." VI "Hiện chưa đọc được hồ sơ của {name}. Trang này không thay đổi gì trong hồ sơ. Vui lòng thử lại sau ít phút." Same shape for the family-level body. Files: `src/lib/copy/family.ts` (`err.recordSafe`, `home.failedSafe`).

**[Major] 2. Round 4's auto-select makes the owner's Homework-point problem fire on the first tap for every family**
- Evidence: before round 4, a 2-child family with no stored choice reaching `/student/assignments` met the picker first; now `studentId` is set on the home (`FamilyDashboard.tsx:451-460`), so `StudentAssignments.tsx:20-23` records a homework visit (point and streak day) for `children[0]` as soon as the parent taps Homework in the bar or the portrait (`ChildPortrait.tsx:452`).
- Why it matters: a parent checking what is due silently gives the child a point and a streak day the child did not earn; across a family with two children, it goes to whichever child sorts first. The owner has not decided, and the change in exposure should be in front of them.
- Fix: owner decision, now with this fact attached. If the owner keeps the point for shared logins, nothing changes; if not, `recordHomeworkVisit` runs only for `role === "student"` (or for a family login only after the child taps "This is me"). File: `src/pages/StudentAssignments.tsx` (not this package). Until decided, the portrait's Navigation and the navigation's Functional stay at 3.

**[Minor] 1. "Checked by the teacher" is stated for every note, including ones written before approval existed**
- Evidence: `sec.lessonFact` "A class note from the lesson on {day}, checked by the teacher." on every latest note (375 y 705-740). Notes before 20261117100100 were published by the automatic analysis; that migration unpublished the pipeline's rows except 2 teacher-edited ones, but the repo cannot show it ran live.
- Fix: verify on live that no `lesson_overviews` row with `transcript_id` set and `NOT edited_by_teacher` lacks an approval (the migration's own query); if any exist, word those "A class note from the lesson on {day}." without the approval clause (needs a column, so "needs backend"), or say nothing about approval at all.

**[Minor] 2. The caveat says "list" in the band and names the wrong cause on a failed enrolments read**
- Evidence: `att.mayBeShort` "Lessons of a class your child has left, or is due to leave, may be missing from this list." is rendered under the band's sentence (`ThisWeek.tsx:68-75`), which is not a list; and `registerMayBeShort(null)` (enrolments read failed, `FamilyDashboard.tsx:167`, `:235`) shows the same "a class your child has left" reason.
- Fix: two keys: band "Lessons of a class {name} has left, or is due to leave, may not be counted here." and, when the cause is a failed read, "Some lessons may not be counted: part of {name}'s record could not be read." `registerFraming` takes the cause (`"ended" | "unread"`). Files: `weekSentence.ts`, `family.ts`, `FamilyDashboard.tsx` (pass the cause on the extras; result shape is a symbol key, so the batch test is unaffected).

**[Minor] 3. (carried, R3 Minor 3, now a stronger claim) An untouched placeholder reads as "attended"**
- Evidence: `ATT_COLUMNS` omits `marked_by` (`FamilyDashboard.tsx:184`); the band now states "This week Châu attended the lesson on Fri 27 Nov." rather than a register count.
- Fix: as R3 (lead decision): read `marked_by` and treat Present with `marked_by IS NULL` on a Held lesson as "not marked yet" (not counted), or confirm live that every register save writes every child's row.

**[Minor] 4. "Shown" is said for marks the strip does not show**
- Evidence: `MAX_MARKS = 16` (`AttendanceStrip.tsx:127`), but the summary uses the page's full `present`/`total`. A child in two classes can pass 16 marks in 30 days.
- Fix: when `total > shown.length`, add "The newest {k} are drawn." / "Hiển thị {k} buổi gần nhất." under the strip, or raise the cap to cover 30 days.

**[Minor] 5. Loading does not hold the tabs' place**
- Evidence: loading-375 goes greeting -> band at y 125; ready 375 has the tabs at y 120-170 and the band at y 190. For 2+ children the band jumps ~65 px.
- Fix: the home cannot know the child count before load; reserve the tab row's height (`min-h-[3.25rem]`) in `PortraitSkeleton` when the stored roster (`loadMyStudents` cache) has 2+ children, or always render an empty tab-height spacer above the band and drop it after load only for one child. File: `PortraitSkeleton.tsx`, `FamilyDashboard.tsx`.

**[Minor] 6. The headline sentence has no test**
- Evidence: no `weekSentence` / `registerFraming` case in `scripts/` (grep). It is the first sentence a parent reads and has 11 branches.
- Fix: `scripts/familyWeekSentence.test.ts`, one case per row of the status file's table, plus `mayBeShort` x {0,1,2+} and `marks: null`. Lead (scripts are read-only to the builder).

**[Minor] 7. Copy repetition and the singular case**
- The band's "A class note from the lesson on Sun 29 Nov is below." and the lesson part's "A class note from the lesson on Sun 29 Nov, checked by the teacher." are the same sentence twice in one screen (375 y 505-575, 705-740). Drop the band's note line when the latest-lesson part is the next thing on the page (always, today), or make it carry the title: "Below: what the class did on Sun 29 Nov, 'Animals on the farm'."
- `week.s.one` "attended the lesson on {day}" drops "so far" while every 2+ branch keeps it; use "This week so far, {name} attended the lesson on {day}." / "Tuần này đến nay, ...".
- "Elsewhere" + "Homework, reports and tuition" + "Homework and daily reports open for Châu; tuition is for the family." (1280 y 845-1010) is three lines of framing for three links; keep the heading, drop the eyebrow and the fact sentence. File: `ChildPortrait.tsx`, `family.ts`.

**[Minor] 8. Shell leftovers (carried)**
- `<install>` element: unstyled English, off the icon line, grey box in dark (all r4 captures y 8-28; `PWAInstallButton.tsx:78-88`). Render the icon-only button, or nothing, in the family/student header.
- Picker initial "L" for both Lê children (`ProfilePicker.tsx:150`): use the last word of the name, as the portrait does.
- Switcher trigger fallback English only (`ProfileSwitcher.tsx:86`); header "Home" without Vietnamese (1280 y 20).
- Points dialog `PeriodPicker` English options and 36 px radios (R3 Minor 1).

**[Minor] 9. Code quality**
- Dead: `TuitionRow` (`NeedsYouCard.tsx:83`) and `lessonDay` (`ChildPortrait.tsx:75`) have no caller; ten unused copy keys kept (`week.attended*`, `week.nothing*`, `week.noMarks`, `att.period*`, `lesson.approved`). Remove them or mark them deprecated in one place.
- `Part` re-implements `Section` locally; if the eyebrow + bilingual heading is needed, add `eyebrow` to the Aurelia `Section` (lead) rather than a portal copy.
- Duplicate accessible names: `article` and band `section` both `aria-label={child.full_name}` (`ChildPortrait.tsx:316`, `:470`); drop the band's label (its h2 already names it).

**[Minor] 10. (carried) No next lesson; class notes readable by every family of the class (policy)** - R3 Minors 7 and 8, lead.

## 6. What is genuinely good and must not be lost

- The register through its lesson: `sessions!inner(date, status)`, Held only, Hanoi window, the same rule in the query and in `registerRows`, a failed read shown as failed.
- `registerFraming` as ONE rule read by both the band and the register: they cannot disagree.
- The week sentence: about the child by given name, Absent kept as the word "absent", "marked so far" where the count is partial, Vietnamese numeric dates.
- The auto-select's guards (hydrated, ready, unset, once): it fixes the next tap without being able to override or loop.
- One arrival motion (the band's Welcome, once a day), no page entrance, cross-fade only after a switch.
- The strip and rows: icon, tone and word for every mark, Absent red with "Absent / Vắng mặt", one direction (oldest first).
- No money figure and no tuition call on the home; nothing unapproved; the assistant behind a labelled button.
- The 1280 band in two columns and the aside starting on the lesson's line.

## 7. Could not judge

- Motion: from code only (reduced motion forced in every capture).
- The "shown" wording and the caveat in the band and the register: no r4 capture has a child with an ended enrolment.
- The second child's panel, the unread alert, a failed part (`err.recordSafe` in place), the picker with its new "Back" button, the switcher and "Viewing: {name}": not captured (the preview's shell roster is empty).
- Live data: whether 20261117100100 ran (Minor 1), how many Held lessons carry untouched placeholders (Minor 3), how many children exceed 16 marks in 30 days (Minor 4).
- Vietnamese quality: every family key is `draft: true`.
- Three or more children's tabs at 375 (overflow of `UnderlineTabs` with long names).

## 8. What it would take to reach the bar

The home needs 95 with no category under 4; the portrait 95; the navigation 90. Every category is at 4 except the two at 3. Getting from 80 to 95 means about four categories at 5 on the home, which is design and copy work, not correctness.

- **Owner decision on the Homework point (Major 2):** lifts portrait Navigation 3 -> 4 (+2) and navigation Functional 3 -> 4 (+3). Without it neither can pass the floor.
- **Functional completeness -> 5 (home and portrait):** Major 1 (honest failure copy), Minors 2, 3, 4 (every count and caveat literally true), Minor 6 (the sentence tested), and a "Next lesson: Tue 1 Dec, 17:30" line in the band from the current enrolments' sessions (Minor 10; the policy already allows it for open enrolments).
- **Information hierarchy -> 5:** remove the repeated note sentence, so the first screen has name, level, the week sentence, the next lesson, then the letter from the classroom; make the "Elsewhere" block one heading and three rows.
- **Visual craftsmanship -> 5:** at 1280 give the attendance part its width (rows in two columns, or the strip and its sentence side by side); remove the shell's Install control from the family header; settle one Vietnamese placement (stacked) everywhere.
- **Design consistency -> 5:** `Part` replaced by the Aurelia `Section` with an eyebrow slot; PeriodPicker bilingual with 44 px radios; picker initials and "Home" in Vietnamese.
- **Responsive -> 5:** a skeleton that holds the tab row (Minor 5); confirm three children's tabs at 375 wrap or scroll with full names.
- **Accessibility -> 5:** one accessible name per region; a live, polite announcement of the selected child when a tab is switched (the panel content changes wholesale).
- **Navigation (the interface) -> 5:** with the Install control gone and the switcher fully bilingual, the shell is the same quality as the page.
- **Animation:** already correct; 5 would need the family portal's "warm and narrative" character shown somewhere it helps a parent (for example the week sentence revealed once with the band on the first arrival), without adding a second arrival motion.
