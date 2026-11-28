# R4-TEACHER-DAILY: The Teacher's Day, round 4

Reviewer: independent, read-only; did not build any of it. Code read at HEAD `d6a3f30e` (integration branch). Round code: merge `9ac85cb1` (`aurelia/tch-daily-r4`), the lead's `b095396e` (sheet `sm:max-w-2xl`, Home / Attendance lit with a query), `cc176274` (Schedule lit with a query), `24f2ab6c` (calendar: a phone's week opens at today), `bd8af35d` (hero actions below the lesson until 2xl; timeline report as a link). Register compared with `git show a553c4d7:src/components/admin/class/AttendanceDrawer.tsx`. Screenshots: `scratchpad\aurelia\review\r5\*.png` (made-up data, reduced motion forced; the fixture's odd times are not defects). No database, no test run, no type check. Motion judged from code, not seen.

## 1. Verdict

- Teacher home: 83/100 - NEEDS REFINEMENT (R1 67, R2 79, R3 83)
- Attendance page: 81/100 - NEEDS REFINEMENT (R1 64, R2 70, R3 70)
- Register sheet: 75/100 - NEEDS REFINEMENT (R1 62, R2 77, R3 80)
- Teacher navigation: 80/100 - NEEDS REFINEMENT (R3 80)

Round 4 fixed what R3 asked for, almost all of it visibly: the attendance page is finally rendered populated and it is a real work queue; register rows are one line from 768 px; the menu stays lit on `?session=`; "View register"; the locked tap shows its reason; the four-way Late row is a 2 x 2 grid. The data path of the register is still the base's. None passes: the register added two things beside Save that are not true (a "Register saved" badge for any held lesson, and a "not looked at yet" count that both captures show contradicting the screen), and on a phone the sheet now shows about three children per screen. The home and the attendance page are held under their bar by repetition, two vocabularies for one state, and the attendance page's second read of today.

## 2. Earlier findings: status

### R3 findings

| R3 | Status | Evidence |
|---|---|---|
| Major 1 attendance page never rendered populated | **Fixed** | t-attendance-1280.png / -375.png: "Two registers need you · 1 finished, not saved · 1 open now", Later today, Done today. |
| Major 2 register rows stack on tablet / desktop | **Fixed** | t-register-1280.png and t-register-768.png: name and the three marks on one line, picker on the right edge (`AttendanceDrawer.tsx:532` `sm:max-w-2xl`, `:758` `sm:ml-auto sm:w-auto`). Six children per 1000 px at 1280. |
| Minor 3 menu lights nothing on a query | **Fixed** | `navSections.ts:60,66,68` add `?*` patterns; t-attendance-1280.png: "Schedule & attendance" lit, "Attendance" tab underlined. |
| Minor 4 one state, two words | **Fixed as asked**, but the chosen word overstates (new Major 1) | `lessonState.ts:45` `HELD_WORD = "Register saved"`, used by DayTimeline, TodayRegisterList and the sheet badge (`AttendanceDrawer.tsx:827`). |
| Minor 5 tap on a locked mark is silent | **Partly** | Visible: `MarkChip.tsx:174-180` now passes a locked option to `onPick`; `AttendanceDrawer.tsx:767,777-784` shows "Stays Present. <reason>" for 5 s. Spoken: still only "<name>: Present" (`:278`), no reason (Minor 6). Not captured. |
| Minor 6 "View class" opens the register | **Fixed** | `TodayRegisterList.tsx:82-86`; t-attendance-1280.png "View register". |
| Minor 7 "Saved:" over a lesson nobody registered | **Partly (moved, not removed)** | The line is now "The lesson is held. Nothing changed since the register was loaded." (`:855`), but the badge right above it says "Register saved" (`:826-827`). |
| Minor 8 four-way Late row at 375 runs together | **Fixed in code, not seen** | `MarkChip.tsx:155` `grid-cols-2 sm:grid-cols-4`. The Late row is below the fold in t-register-375.png. |
| Minor 9 Back loses changes silently | **Not fixed** (known; needs a data router) | unchanged. |
| Minor 10 phone calendar hides today; today read twice | **Partly** | Calendar: `24f2ab6c` scrolls a phone's week to today (`TimeGridView.tsx:229-238`); not seen (no capture reaches the calendar at 375). Second read of today on the attendance page: not fixed (`GlobalCalendar`, lead's ruling 3 in TCH-DAILY). |
| Minor 11 dead `focusLabel` prop | **Fixed** | `DayTimeline.tsx:264-273` has no such prop. |
| Minor 12 home timeline rows tall | **Fixed** | h-teacher-1280.png: one line per lesson, action column on the right (`DayTimeline.tsx:261-262`). |

### Older items carried

| Item | Status | Evidence |
|---|---|---|
| R1 g: class list cannot report a failed read | **Fixed** (outside the package) | `src/lib/teacherAccess.ts:90-92` "A failed read throws (since 29 Nov 2026)". |
| Participation points for admins / UTC date | **Open, correctly** (owner) | `AttendanceDrawer.tsx:887` still `role === "teacher"`. |

## 3. Verified in code (the register)

**a. Saving happens only from the Save button; closing never saves: YES.**
- `saveAllMutation.mutateAsync` has one caller, `saveAllAttendance` (`AttendanceDrawer.tsx:243-246`); it has one caller, `saveAndSeal` (`:414-422`); it has one caller, the Save button's `onClick` (`:862`). Grep of the file finds no other `mutate`/`mutateAsync` of it.
- X, Escape and the scrim go through `Sheet onOpenChange` -> `requestClose` (`:529`, `:440-445`): no changes -> `onClose()`; changes -> the question. In-sheet links go through `leaveTo` (`:448-454`). The question's buttons are "Close without saving" (`:934`) and "Keep editing" (`:937`, focused `:922-925`); neither saves. `beforeunload` only asks (`:467-475`). Back / route change unmounts with nothing saved (and nothing asked, R3 Minor 9).
- The round's new state (`currentId`, `refusedId`, `seen`) and the IntersectionObserver effect (`:350-366`) set no mark and call no mutation.

**b. Save call and arguments same as at the base: YES.** The `saveAllMutation` block extracted from `a553c4d7` and HEAD differs only by the four added `onSuccess` lines (two comments, `invalidateQueries([DAY_LESSONS_KEY])`, `invalidateQueries(["attendance-tool-counts"])`), cache only. `saveAllAttendance` is byte-identical (`mutateAsync(attendance)` then `onClose()`). `mark-attendance` body is still `{ sessionId, batch: Object.entries(entries).map(...) }`.

**c. Late not choosable, a stored Late still shown: YES.** `MarkPicker` offers `REGISTER_MARKS` (Present / Absent / Excused, `MarkChip.tsx:104`) and adds Late only while the child's mark IS Late (`:135`). Keys 1/2/3 map to the three (`:36-42`). Left / right walk only the shown marks (`:194-201`), so Late is reachable only while it is already the mark; once changed away it is gone, as at the base. Late is counted in the tally (t-register-1280.png "6 present, 1 late, 1 absent").

**d. The proof lock: a locked mark still cannot be set by any path; the refusal is announced: YES (announced without its reason).**
- Every write of the `attendance` state: `:158` (from the read), `:165` (from a re-read after a refused save), `:265-268` `toggleAttendance` (the old non-Ivory badge; `nextStatus(..., locked)` skips Absent / Excused for a locked child, `attendanceProof.ts:74-80`), `:281` `setMark`. There is no other `setAttendance`.
- `setMark` (`:275-283`, unchanged from R3) returns before `setAttendance` when `proof.locked(id) && statusIsLockedOut(status)` (Absent or Excused, `attendanceProof.ts:69-71`).
- Tap: `MarkChip.tsx:174-180` returns for read-only and for the chosen mark, else calls `onPick(mark)`; the drawer's `onPick` (`:764-769`) returns on `!canEdit`, shows the reason (`showRefusal`), then calls `setMark`, which refuses. Keys 1/2/3 (`:183-192`) and left / right (`:194-201`) call the same `onPick`; focus is not moved onto a locked option. Up / down only move focus (`:203-207`). The locked option stays `aria-disabled` (`:170`).
- Announcement: `setMark` says "<name>: <kept mark>" in the polite region (`:278`, `:808`). The reason is visible text only (`:777-784`), not spoken (Minor 6).

**e. "Saved" still means the lesson is Held; the new wording never says "saved" for a lesson held without a teacher's save: FIRST PART YES, SECOND PART NO.**
- `registerSaved = session.status === 'Held'` and `notSavedYet` are unchanged (`:342-343`); `lessonState` sets `held` only for `status === "Held"` (`lessonState.ts:70-71`).
- But the state badge beside Save reads `HELD_WORD` = "Register saved" whenever the lesson is Held and nothing changed (`AttendanceDrawer.tsx:826-827`), and the home's card and timeline and the attendance page's "Done today" read the same word for every Held lesson (`lessonState.ts:45,71`). An admin's manual hold (`manage-session` change-status) or the Stars sync holding the lesson after writing one child's marks therefore shows "Register saved" with no teacher's save. Only the sentence under the badge was reworded (`:852-855`). See Major 1.

**f. Save hidden until a read succeeded: YES.** The footer renders only when `canEdit && !studentsLoading && !studentsFailed` (`:803`); the list is hidden on `studentsFailed` (`:733`) and the error state has Retry (`:705-712`). A failed read throws (`:97`, `:116`) instead of returning children, so it never seeds everyone Present.

**g. The counts beside Save are counted from the marks on screen and cannot disagree with what Save writes: the TALLY yes, the "not looked at" count is not about Save and is not reliable.**
- Tally (`:370-382`): one pass over every enrolled child (not only those matching the search), mark = `attendance[id] ?? s.status`. Save sends `Object.entries(attendance)`, whose keys are exactly the enrolled children (seeded from the same `students` at `:152-160` and `:165`). Same set, same values, so "N present, N absent…" is what Save will send. (What the database keeps can still differ when proof refuses a change; that is said after the save, as before.)
- "N not looked at yet" (`:312-322`, `:350-366`, `:383`) counts children whose row has not been 60 % on screen above a 160 px band, or whose marks were not touched. It is not a property of the marks and Save ignores it. Both captures show "8 not looked at yet" with six (1280, 768) or four (375) rows fully on screen (Major 2).

**h. "Needs you" on the home lists only open registers that are not saved: YES.** `waiting` (`TeacherDashboard.tsx:283-286`) filters `registerWaiting` (`lessonState.ts:86-90`: not Held AND (finished and Scheduled, OR in progress with the register window open)). The phone line counts the same array (`:295-296`). The attendance page's "Needs you" group is the same predicate (`TodayRegisterList.tsx:58-62`). h-teacher-1280.png: the two named registers are exactly the two not-held open ones of the timeline.

**i. The home and the attendance page share one read of today's lessons: YES for the day's lists; the attendance page still reads today a second time through the calendar.** Both call `useTodayLessons()` (`TeacherDashboard.tsx:140`, `TeacherAttendance.tsx:32`), key `[DAY_LESSONS_KEY, userId, todayKey()]`, one cache entry. `GlobalCalendar` on the attendance page (`TeacherAttendance.tsx:130`) runs its own ranged query that includes today (lead's ruling 3; not merged).

## 4. Scores

### Teacher home - 83/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Day rows now one line with a right action column and one filled button (h-teacher-1280.png); but a saved lesson's "Open register" is an outlined button of the same weight as a waiting "Mark attendance" (rows 00:00 and 01:34), the hero's right half is empty above its actions at 1280, and "Edit profile" floats between the title and the meta line. |
| Information hierarchy and usability | 15 | 5 | 15 | Within three seconds at 1280 and 375: NOW card with the one filled action, "2 registers waiting" naming each, and the phone line right under the card (h-teacher-375.png). |
| Animation and interaction (from code) | 15 | 4 | 12 | StateChange fades a changed state once at 200 ms, nothing on a re-render or at Off (`StateChange.tsx:139-153`); the page still enters at 320 ms on every visit (`Page` default `enter`, unlike the attendance page's `enter={false}`). Judged from code. |
| Functional completeness | 15 | 4 | 12 | Every region has loading / failed / empty; "Register saved" is claimed for lessons held without a teacher's save (Major 1). |
| Navigation and discoverability | 10 | 4 | 8 | Home lit with a query; links land where they say; the class page it links to (`/teacher/classes/:id`) lights nothing in the menu (Minor 9). |
| Responsive behaviour | 8 | 4 | 6.4 | 375: first screen is the date, greeting, hero and the Needs-you line; every timeline row repeats a full-width outlined button, including the saved one. |
| Accessibility | 7 | 4 | 5.6 | Hero is a labelled `section` with `<time>`s and a polite region; when only the register opens, the region says "<class>: In progress" again, not that it opened (Minor 7). |
| Performance | 5 | 4 | 4 | No new read; shared today cache. |
| Design consistency | 5 | 4 | 4 | "Open register" here, "Check marks" on the attendance page for the same held-and-open lesson (`LessonActions.tsx:180` vs `TodayRegisterList.tsx:83`). |

### Attendance page - 81/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | A genuine queue: strong-edged waiting rows, one filled label, calm Later and one-line Done (t-attendance-1280.png); two stacked headings ("Today", then "Two registers need you"), "Kindy / Sunbeams" split over two lines and "yet." alone on a line at 375. |
| Information hierarchy and usability | 15 | 5 | 15 | The first thing read is "Two registers need you · 1 finished, not saved · 1 open now", then the late one with the filled action (both widths). |
| Animation and interaction (from code) | 15 | 4 | 12 | No entrance, 140 ms hover; the promised fade of a row arriving in Done today never plays (it remounts in another list, Minor 8). Judged from code. |
| Functional completeness | 15 | 4 | 12 | Loading / failed (with "not an empty day") / empty / ready; open row marked `aria-current`; "Register saved" for any Held lesson (Major 1). |
| Navigation and discoverability | 10 | 4 | 8 | Lit with `?session=`; "View register" says what it opens; the description describes the page's layout instead of helping. |
| Responsive behaviour | 8 | 4 | 6.4 | 375: waiting rows keep full-width thumb targets, Done rows stay one line; calendar at 375 not captured. |
| Accessibility | 7 | 4 | 5.6 | Each group a labelled section; every row one button with a full spoken name; cancelled row is not a button. |
| Performance | 5 | 3 | 3 | Today read twice (the hook and GlobalCalendar's range), unchanged. |
| Design consistency | 5 | 3 | 3 | One state, three vocabularies on one page: queue "Register not marked" / "Register saved", calendar legend "Needs attendance" / "Held took place", chip "2 need attendance" (t-attendance-1280.png y 1087-1222); "Check marks" vs the home's "Open register". |

### Register sheet - 75/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One-line rows with the picker on the right edge, chosen mark raised and ringed (t-register-1280.png); rows show through below the sticky Save bar at every width (Minor 1), title centred on a phone over a left-aligned body. |
| Information hierarchy and usability | 15 | 4 | 12 | State badge, tally and the one sentence beside Save answer "what will Save do"; a third number ("8 not looked at yet") competes with them. |
| Animation and interaction (from code) | 15 | 4 | 12 | 200 ms sheet, 140 ms mark colour, row edge at `hover` duration, refusal timer cleaned up; nothing replays. |
| Functional completeness | 15 | 3 | 9 | Data path intact and the lock reason now shown, but the badge claims "Register saved" for lessons nobody registered (Major 1) and the "not looked at" count is wrong in every capture (Major 2); saved, failed, locked and Late states were not captured (t-register-saved-1280.png is the unsaved state). |
| Navigation and discoverability | 10 | 4 | 8 | Title "Register" when read-only; links ask before leaving with changes. |
| Responsive behaviour | 8 | 3 | 4.8 | 375: two stacked link cards, search, a three-line hint and a ~220 px Save bar leave about 455 px for the list: three and a half children per screen (Major 3). |
| Accessibility | 7 | 4 | 5.6 | Radio groups with roving tab stop, current row ringed without colour alone, own live region; a refused tap is spoken as "<name>: Present" with no reason (Minor 6). |
| Performance | 5 | 4 | 4 | One read; the observer is rebuilt on every search keystroke (cheap). |
| Design consistency | 5 | 4 | 4 | Same badge word as the lists; Save's label "Save the register" matches the question. |

### Teacher navigation - 80/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Nine calm sentence-case entries with icons; the lit state is finally visible (t-attendance-1280.png). |
| Information hierarchy and usability | 15 | 4 | 12 | "Schedule & attendance" opens Attendance first; tabs Schedule / Attendance / Who's speaking. |
| Animation and interaction (from code) | 15 | 4 | 12 | Marker glide respects motion level (unchanged since R3). |
| Functional completeness | 15 | 4 | 12 | Query cases fixed; `/teacher/classes/:id` (the home's My classes link) and `/teacher/recorder/phone` light nothing (Minor 9). |
| Navigation and discoverability | 10 | 4 | 8 | Tab strip drawn on `?session=`; breadcrumb "Teacher > Attendance". |
| Responsive behaviour | 8 | 4 | 6.4 | 375 header: menu, title, bell, account; tabs fit at 375 (t-attendance-375.png). |
| Accessibility | 7 | 4 | 5.6 | `aria-current="page"`, labelled nav, 44 px targets. |
| Performance | 5 | 4 | 4 | Pure matching. |
| Design consistency | 5 | 4 | 4 | Breadcrumb names "Attendance", menu "Schedule & attendance" (acceptable with the tab strip). |

## 5. Findings, most severe first

**[Major] 1. "Register saved" is said for every held lesson, including ones nobody registered** - `lessonState.ts:45,71` (`HELD_WORD`), `AttendanceDrawer.tsx:826-827` (badge), shown in DayTimeline, NowNext, TodayRegisterList "Done today"; also "Every register today is saved." (`TeacherAttendance.tsx:84`, `TeacherDashboard.tsx:395`). R3 Minor 7 removed "Saved:" from the sheet's sentence; round 4 put "Register saved" in a badge directly above that sentence and in both lists. Why it matters mid-lesson: when the Stars sync or an admin holds the lesson, the teacher's hero and Needs you say the register is done, so the children nobody marked stay seeded Present and nobody looks. The predicate (Held) is the lead's ruling and cannot tell who held it; the word must not claim more than the predicate knows. Fix: `HELD_WORD = "Lesson held"` (true for every writer of Held), the sheet badge `{HELD_WORD}` unchanged in code, and the two summary lines "Every lesson today is held." Keep "Save the register" as the button. Files: `lessonState.ts` (package), `TeacherAttendance.tsx`, `TeacherDashboard.tsx`.

**[Major] 2. "N not looked at yet" contradicts the screen and promises a check it does not make** - t-register-1280.png and t-register-768.png: "8 not looked at yet" with six rows fully visible; t-register-375.png the same with four visible. `AttendanceDrawer.tsx:312-322,350-366,383`. Whether the cause is the capture (a background or headless page may not deliver IntersectionObserver notifications; the sheet also slides in from off-screen) or the code, it was never seen right. And when it works it means "scrolled past", so a teacher who scrolls the list once sees nothing beside Save and may read that as "everyone checked" (the builder's own Needs-the-lead 2). Beside Save, a number has to be true or absent. Fix: delete the `notLookedAt` span and the `seen` / observer code (`:309-322`, `:349-366`, `:383`, `:830-832`, `markSeen` in `onVisit`). If the owner wants the idea, the honest form is "N children below; scroll to check them" computed from the scroll position at Save time, and it needs a capture that proves it. File: `AttendanceDrawer.tsx`.

**[Major] 3. On a phone the register shows about three children per screen** - t-register-375.png: link cards (stacked, ~150 px), search, a three-line hint (`:726-729`; the keys hint is hidden only under `pointer:fine`, which the capture emulates as fine), then four rows, then a Save bar of badge + tally, "8 not looked at yet", a two-line sentence and a full-width button (~220 px, `:806-869`). Why it matters: a teacher marking 15 children on a phone scrolls five screens with a fifth of each covered. Fix: on a phone (below sm) put Lesson report and Who's speaking side by side as two compact buttons (`grid-cols-2`, single-line labels, captions hidden below sm); drop Major 2's line; put badge and tally on one line and show the sentence only when `unsavedCount > 0` or on a failure (the badge already says "Not saved yet"); keep Save full width. Target: at least six children visible at 375 x 812. File: `AttendanceDrawer.tsx`.

**[Minor] 1. Rows show through below the sticky Save bar** - t-register-1280.png bottom right (a green "Present" outline under "Save the register"), t-register-375.png bottom ("Đỗ Quang Hải" under the button). The bar is `sticky bottom-0` inside `SheetContent`'s `p-6` scroll box (`:806`, `ui/sheet.tsx:39`), so it sticks 24 px above the sheet's edge. Fix: `-bottom-6` plus `pb-8` on the bar (or `pb-0` on this sheet's content) so it sits flush. File: `AttendanceDrawer.tsx`.

**[Minor] 2. A saved lesson's register is as loud as a waiting one on the home** - h-teacher-1280.png row 00:00 "Open register" outlined like row 01:34 "Mark attendance"; h-teacher-375.png both full-width. `LessonActions.tsx:176-182`. Fix: for `marked` with `emphasis="secondary"`, a `TextLink` "Check marks" (the attendance page's word, `TodayRegisterList.tsx:83`), keep the outlined button only for a waiting register.

**[Minor] 3. Five "Mark attendance" controls for two registers on the home at 1280** - h-teacher-1280.png: hero (filled), aside x2, timeline 01:34. Fix: on lg, where the aside is beside the day, the aside names the registers without its own links (the day rows hold them), or the timeline row of a register already listed in the aside says "Listed in Needs you". `TeacherDashboard.tsx:374-385`.

**[Minor] 4. Attendance page: two headings and a description of the layout** - t-attendance-1280.png: "Today" (`TeacherAttendance.tsx:98`) then "Two registers need you" (`TodayRegisterList.tsx:246`); description "The registers that need you come first; the rest of today and other days follow." (`:95`). Fix: drop the "Today" heading when the queue has a waiting group (the eyebrow carries the date), and replace the description with nothing or with the day's one fact.

**[Minor] 5. Three vocabularies for one state on the attendance page** - t-attendance-1280.png: queue "Register not marked" / "Register saved", calendar legend "Needs attendance … started, attendance not taken" / "Held took place", chip "2 need attendance". GlobalCalendar's legend and chip (lead): use the queue's words, and drop the chip on this page where the queue already counts.

**[Minor] 6. A refused tap is spoken without its reason** - `AttendanceDrawer.tsx:767-768`: `showRefusal` then `setMark`, whose announcement (`:278`) is "<name>: Present", the same as a successful Present. Fix: after `setMark` in `onPick`, `announce(\`${name} stays ${current}. ${proof.reason(id)}\`)` (the later call replaces the earlier through `announceTimer`). `setMark` stays unchanged.

**[Minor] 7. The hero announces "In progress" when only the register opened** - `NowNext.tsx:44,81`: the key includes `open/shut`, the spoken text is `state.word`, which does not change. Fix: speak "<class>: register open" when only `registerOpen` changed.

**[Minor] 8. The promised fade into "Done today" never plays** - TCH-DAILY round 4 says a saved row arrives in Done today with its badge faded; `TodayRegisterList.tsx:243-282` renders it in a different `<ul>`, so a new `StateChange` mounts with the held key as its first key (`StateChange.tsx:140-143`) and shows it at once. Harmless (teacher motion budget), but the status claim is wrong: correct the status file or accept it.

**[Minor] 9. Pages a teacher opens daily light nothing in the menu** - `/teacher/classes/:id` (My classes' rows, `TeacherDashboard.tsx:533`) and `/teacher/recorder/phone` match no member (`navSections.ts:58-115`). Fix: Home's `alsoOn` gains `"/teacher/classes/*"` (or a My classes entry), Record & transcripts gains `"/teacher/recorder/*"`. File: `navSections.ts` (lead).

**[Minor] 10. Small craft at 375 and 1280** - t-attendance-375.png Done row "Kindy / Sunbeams" breaks (DONE_GRID middle column ~110 px beside "No register"; let the class line `whitespace-nowrap` up to the column or move the badge below the name) and "Finished at 02:35. Not saved / yet." leaves one word alone (`text-pretty` on the sentence); h-teacher-1280.png hero has its actions on their own line under an empty right half (`NowNext.tsx:83` is `2xl:flex-row`; its header comment at `:8-11` still says `sm`); the sheet title is centred on a phone (`ui/sheet.tsx:104`, override with `text-left` on this `SheetHeader`).

**[Minor] 11. `DaySection` is a second Section** - `day/DaySection.tsx` copies `Section` to get a sans heading. Fix (lead): a `headingTone="sans"` (or `level="working"`) prop on the aurelia `Section`, then delete `DaySection`.

**[Minor] 12. Carried**: Back loses changed marks silently (needs a data router); today read twice on the attendance page (GlobalCalendar).

## 6. What is genuinely good and must not be lost

- The register's data path: Save is the only write, the call is the base's, closing never saves, the question focuses "Keep editing", a failed read hides the list and Save.
- The proof lock now explains itself under the child instead of doing nothing, without loosening `setMark` by a character.
- The tally beside Save ("6 present, 1 late, 1 absent") counts exactly what Save sends.
- One-line register rows at tablet and desktop with the picker on the right edge; the 2 x 2 Late grid on a phone.
- The attendance page as a work queue: count in words, late first, one filled label, calm later rows, one-line done rows, the open row marked current.
- The home's hero plus Needs you naming each waiting register; the phone's one-line summary under the card.
- Motion discipline: no entrance on the attendance page, a 200 ms state fade that cannot replay, 200 ms sheet.

## 7. What I could not judge and why

- The register saved, failed, refused, proof-locked, read-only and Late-at-375 states: not captured (`t-register-saved-1280.png` is the same Scheduled lesson as `t-register-1280.png`; the preview's DrawerPage passes `status: "Scheduled"` only). Judged from code.
- Whether the "not looked at" count is wrong because of the capture or the code (Major 2): either way it was never seen correct.
- The search box looks focused on open in all register captures; nothing in the sheet sets that focus (Radix would focus the first link), so it is probably the harness. If it is real, a phone keyboard opens over the register on every open.
- The calendar's phone week opening at today (`24f2ab6c`): no 375 capture reaches the calendar.
- Dark mode of the attendance page and the register: only the home was captured dark (it holds up: the cream filled button and the badges keep contrast).
- Motion: from code only.

## 8. What would it take to reach the bar

**Teacher home (95; needs 5s in most categories):**
- Craft 5: Minor 2 (saved row quiet), Minor 3 (one place per action), Minor 10 hero layout at 1280 (actions beside the lesson from lg, or the card narrower so no dead half).
- Animation 5: `enter={false}` on the home too (it is opened many times a day), keep StateChange.
- Functional 5: Major 1.
- Navigation 5: Minor 9.
- Responsive 5: timeline rows on a phone with one quiet action each (Minor 2 does most of it).
- Accessibility 5: Minor 7.
- Consistency 5: one action word per state across home and attendance page.

**Attendance page (95):**
- Craft 5: Minor 4 and the 375 line breaks (Minor 10).
- Animation 5: decide the Done-today fade (Minor 8), nothing more.
- Functional 5: Major 1.
- Navigation 5: a description that helps or none.
- Performance 4+: GlobalCalendar not re-reading today on this page (lead).
- Consistency 4+: Minor 5 and the "Check marks" / "Open register" word.

**Register sheet (95):**
- Functional 4+: Majors 1 and 2; capture the saved, failed and locked states.
- Responsive 4+: Major 3 (six children visible at 375).
- Craft 5: Minor 1 (flush bar), centred title.
- Accessibility 5: Minor 6.
- Hierarchy 5: with Major 2 gone, badge + tally + Save is the whole answer.

**Teacher navigation (90):** functional 5 with Minor 9; that alone brings it to 83. To 90 it also needs a 5 in craft or hierarchy: for example, a "My classes" entry so the class page a teacher opens daily has a home in the menu, which settles both.
