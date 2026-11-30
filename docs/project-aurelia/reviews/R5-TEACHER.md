# R5-TEACHER: the teacher portal, round 5 (C1 TCH-DAY and C1 TCH-PAGES)

Reviewer: independent and read-only. I built none of this. Code read in the `aurelia/cont` worktree at HEAD `52772d4b` (the round's merges are `9391d318` TCH-DAY and `b55b5721` TCH-PAGES, plus the lead's `01960fb2`), diffed against `0cce513d`. Screenshots: `scratchpad\aurelia-cont-shots\r5\teacher\*.png`. They use made-up data with reduced motion forced, and the 390 px shots are a phone frame. The fixture's odd times are not defects.

I did not run tsc, vite, a test suite, a dev server or a database query. **I judged motion from the code; I did not see it.**

## 1. Verdict

- Teacher home: 86/100 - NEEDS REFINEMENT (R4 83, bar 95)
- Attendance page: 86/100 - NEEDS REFINEMENT (R4 81, bar 95)
- Register sheet: 80/100 - NEEDS REFINEMENT (R4 75, bar 95)
- Assignments and grading, incl. video review: 80/100 (80.4) - NEEDS REFINEMENT (R2 77, bar 90)
- Class page, in-lesson tools, materials: 74/100 - NEEDS REFINEMENT (R2 74 class / 77 materials, bar 90)
- Teacher navigation: 83/100 - NEEDS REFINEMENT (R4 80, bar 90)

This round fixed what it was asked to fix, and the data paths are honest.

- The register's save call is unchanged.
- "Saved" appears only after the server answers.
- A failed save keeps the marks and offers Try again.
- Unsaved marks survive Back without passing the proof lock.
- "Lesson held" replaces the untrue "Register saved".
- One file now holds the day's words.
- The grading list's filters and the open piece of work live in the address.
- Video review matches the child by id.

Nothing passes, for these reasons:

1. **The register's first focus lands in the search box.** This is the code (Radix), not the harness. Phone and keyboard users pay for it on every open.
2. **A phone still shows about 2.5 children per register screen.**
3. **The class and lesson context is not wired.** Six pages can now take `?class=` / `?session=`, but only one link in the app passes it.
4. **The grading page shows no work on a phone's first screen.**

## 2. Checks the lead asked for

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes** | `AttendanceDrawer.tsx:213-225`: "Saved" outcome and toast are set only in `onSuccess`. `:508-517`: the Seal runs only after `mutateAsync` resolves, and only if the sheet was still open (`:277-282`). `registerNote` says "Saved at" only for `kind: "saved"` (`teacherDay.ts:125-133`). The `mark-attendance` invoke and its `batch` mapping are byte-identical to the base (`:184-195`). `saveAllMutation` has one caller. |
| A failed read never shows everyone Present or 0 | **Yes** | Register read: both reads throw (`:99`, `:118`). The list, tally and Save are hidden on `studentsFailed` (`:804-811`, `:832`, `:916`). Kept marks go back only onto a read that succeeded (`:422-441`). tch-register-readfail-390.png shows no list and no Save. The home and attendance page say "This is not an empty day" (`TeacherDashboard.tsx:373`, `TeacherAttendance.tsx:160`). The grading count reports its own failure (`:470-478`). |
| TA restrictions unchanged | **Yes** | The new hero links depend on `teacherProfile?.staffType === "teacher"` (`TeacherDashboard.tsx:174-180`). tch-home-ta-390.png has no "Class roster" or "Homework to grade". `canEdit` and the role branches in the sheet are untouched (`:414`, `:642`, `:673`, `:1021`). |
| Absent red with its word | **Yes (unchanged)** | `MarkChip.tsx:18`: X icon, danger tone, the word "Absent". No commit touched `MarkChip` this round. |
| Teacher motion within 200 ms on repeated tasks | **Mostly** | Home and attendance page have no entrance (`enter={false}`). `StateChange` fades opacity only: 200 ms at Full, 140 ms at Calm, nothing at Off, once per state per lesson (`StateChange.tsx:38-55`). The sheet takes 200 ms (`:630`). Exceptions: Assignments and the class page still enter in 320 ms on every visit (Minor 7). Every register save ends with a 660 ms Seal on a 2.2 s card, plus a toast (Minor 14). |
| Unsaved marks across Back | **Yes, safely** | Ids and mark words only (`registerDraft.ts:29-38`). A kept mark is put back only when the server still holds its base mark (`:115-142`), never past the proof lock, and re-checked when proof arrives late (`AttendanceDrawer.tsx:455-469`). |
| Home grading count matches the list and leaves out video | **Filters match; the count does not** | See Minor 1. |
| Done-today state fades once | **Yes** | `memoryId` module memory (`StateChange.tsx:22, 38-44`), used by both lists (`TodayRegisterList.tsx:151`, `DayTimeline.tsx:91`). |
| Video matched by the child's id | **Yes, in code** | `childFirst` (`teacherPageContext.ts:341-350`). `VideoReviewQueue.tsx` adds `student_id` to the select and marks the row "This child" in words with a stronger edge. Not in any screenshot (section 6). |

## 3. Earlier findings: status

| Item | Status | Evidence |
|---|---|---|
| R4 Major 1: "Register saved" for any Held lesson | **Fixed** | `LESSON_WORDS.held = "Lesson held"` (`teacherDay.ts:25`). tch-home-1280.png and tch-attendance-1280.png show "Lesson held". |
| R4 Major 2: "N not looked at yet" | **Fixed** (removed) | No trace in `AttendanceDrawer.tsx`. |
| R4 Major 3: about three children per phone screen | **Partly; still Major** | Link cards now sit side by side and the false count is gone. tch-register-390.png still shows 2.5 children (Major 2 below). |
| R4 Minor 1: rows showing below the Save bar | **Fixed** | `-bottom-6 ... pb-8` (`:922`). tch-register-1280.png is flush. |
| R4 Minor 2: a held lesson's register as loud as a waiting one | **Fixed** | `LessonActions.tsx:57-62` uses a TextLink "Check marks". tch-home-1280.png row 08:21. |
| R4 Minor 3: five "Mark attendance" controls | **Fixed** | The aside links are `lg:hidden` (`TeacherDashboard.tsx:437`). |
| R4 Minor 4: two headings plus a layout description | **Fixed** | tch-attendance-1280.png. "Today" is sr-only (`TeacherAttendance.tsx:144`). |
| R4 Minor 5: three vocabularies | **Fixed** | `copy/teacherDay.ts`. The calendar uses `UNMARKED_WORD` / `HELD_WORD` (`calendarStatus.ts`), and its chip is off on the attendance page. tch-class-1280.png legend. |
| R4 Minor 6: refusal spoken without its reason | **Fixed** | `AttendanceDrawer.tsx:882-884`. |
| R4 Minor 7: hero said "In progress" when the register opened | **Fixed** | `NowNext.tsx:72-74, 111`. |
| R4 Minor 8: Done-today fade never played | **Fixed** (code) | See section 2. |
| R4 Minor 9: class page and recorder lit nothing | **Fixed** | `navSections.ts:61, 114`. tch-class-1280.png lights Home. |
| R4 Minor 10: craft at 375 / 1280 | **Mostly fixed** | Done rows put the badge under the name on a phone. `text-pretty`. Sheet title is `text-left`. The hero still has a split edge at 1280 (Minor 10 below). |
| R4 Minor 11: `DaySection` was a second Section | **Partly** | It now wraps `Section` (`DaySection.tsx`). A `headingTone` prop is still the lead's. |
| R4 Minor 12: Back lost marks; today read twice | **Fixed** | Draft in sessionStorage. The calendar mounts on request (`TeacherAttendance.tsx:81-99`). |
| R2 N13: video matched by name | **Fixed** | See section 2. |
| R2 N1, N2, N7 | **Fixed on main before this round** (spot-checked) | `useLanguageSupport.ts:41-103` throws. No "Failed to award/add/update" toast remains. `LeaderboardTool.tsx:52` and `TeamMaker.tsx:179` read `isError`. |
| R2 m9: "Homework calendar" shortcut | **Fixed** | `navSections.ts:191-192`. |
| R1 m1: home count vs list | **Partly** | See Minor 1. |

## 4. Scores

### Teacher home: 86/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One filled action, quiet held rows ("Check marks · Lesson report") and an aside without duplicate links (tch-home-1280.png). But the hero's buttons are right-aligned while its links sit left under them, with an empty left half. "Edit profile" floats between the title and the meta line. At 390 the classroom-tools button covers content, and the TA's name breaks as "Lê / Thị Hồng Nhung" (tch-home-ta-390.png). |
| Information hierarchy and usability | 15 | 5 | 15 | Within three seconds at both widths: the NOW card with its one filled action, then "Needs you" naming each waiting register, then the phone's one-line summary. |
| Animation and interaction (from code) | 15 | 5 | 15 | No entrance (`TeacherDashboard.tsx:530`). States fade once at 200 / 140 / 0 ms and never replay, even across lists. The NowLine moves by transform every 30 s. Nothing blocks input. |
| Functional completeness | 15 | 4 | 12 | Save states beside every roster action, TA gating, and video left out of the count. But the count still disagrees with the list (Minor 1). The hero and timeline say "Mark attendance" where the queue says "Open and try again" (Minor 2). The hero carries no materials or lesson context (Major 3). |
| Navigation and discoverability | 10 | 4 | 8 | The class page lights Home and the hero links carry the class. But only 1 of the 6 pages that can take context is linked from anywhere (Major 3). |
| Responsive behaviour | 8 | 4 | 6.4 | 390: date, greeting, hero, then the Needs-you line. The tools button sits over "Open attendance →" (tch-home-390.png) and over the TA's first class name (tch-home-ta-390.png). |
| Accessibility | 7 | 4 | 5.6 | Labelled hero section, `<time>`s, polite region that now says "register open", a NowLine progressbar, and "See them" moves focus. No keyboard walk possible. |
| Performance | 5 | 4 | 4 | Same reads as before, and today's lessons share one cache. |
| Design consistency | 5 | 4 | 4 | One vocabulary at last. Time ranges are written two ways ("13:01 – 14:31" in the hero, "08:21 / to 09:21" in the rows), and the register actions do not follow the note (Minor 2). |

### Attendance page: 86/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | A true work queue with one heading, late rows first, a filled label, calm Later rows and one-line Done rows (tch-attendance-1280.png). The draft row is clear but tall: two badges, two sentences and the action (tch-register-draft-390.png). At 390 the tools button covers the Later row's action. |
| Information hierarchy and usability | 15 | 5 | 15 | "Two registers need you · 1 finished, not marked · 1 open now" is read first. |
| Animation and interaction (from code) | 15 | 5 | 15 | No entrance, 140 ms hover, and the fade into Done today now plays once. |
| Functional completeness | 15 | 4 | 12 | Today is read once; the calendar opens on request and is kept in the URL; a failed read forces the calendar open as a fallback; save notes appear on every row. But "Finish and save" opens the sheet rather than saving (Minor 3), and the draft count is not checked against the server until the sheet opens. |
| Navigation and discoverability | 10 | 4 | 8 | Lit with `?session=`. "Show other days" has `aria-expanded` and lives in the URL. |
| Responsive behaviour | 8 | 4 | 6.4 | Rows keep full-width thumb targets at 390. The tools button covers the bottom row's action (tch-attendance-390.png, y 772-828). |
| Accessibility | 7 | 4 | 5.6 | Each row is one button whose name includes the note's word but not its reason (a failed save's message is visible only). The sr-only "Today" keeps heading order. |
| Performance | 5 | 4 | 4 | The second read of today is gone. Every mark tap in the open register re-renders the whole page, and the calendar too when shown (Minor 6). |
| Design consistency | 5 | 4 | 4 | The same words as the home and the sheet. The same register is labelled "Open and try again" here and "Mark attendance" on the home (Minor 2). |

### Register sheet: 80/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | At 1280: one-line rows, a flush Save bar and a left-aligned title (tch-register-1280.png). At 390 the link labels wrap ("Who's / speaking") and the search shows a focus ring and caret on open. |
| Information hierarchy and usability | 15 | 5 | 15 | Badge, tally, one sentence and Save answer "what will Save do". A changed child says so under the name. |
| Animation and interaction (from code) | 15 | 4 | 12 | 200 ms sheet and 140 ms marks; nothing replays. Each save ends in a toast, a 660 ms Seal on a 2.2 s card, and a "Saved at" note: three confirmations of one daily act (Minor 14). |
| Functional completeness | 15 | 4 | 12 | Saving / Still saving / Not saved / Try again; marks kept across Back and reload; the proof lock re-checked; never two saves at once; and "took it after all" detected. Gaps: the search is accent-sensitive (Minor 4), and the Seal says "Register complete" after a partial refusal. |
| Navigation and discoverability | 10 | 4 | 8 | Links ask before leaving with changes. The close question has three honest buttons, with "Keep editing" focused. |
| Responsive behaviour | 8 | 3 | 4.8 | About 2.5 children per screen at 390 × 844 (Major 2). The first focus may raise the on-screen keyboard (Major 1). |
| Accessibility | 7 | 3 | 4.2 | First focus goes to the search, so the advertised "1 / 2 / 3" keys type into it and empty the list (Major 1). Otherwise strong: radio groups, roving focus, refusals spoken with their reason, and `role="alert"` on a failed save. |
| Performance | 5 | 4 | 4 | One read. A draft is written on every tap (cheap). |
| Design consistency | 5 | 4 | 4 | "Not saved" means a just-made change (warn, under the name) and also a failed save (danger badge) (Minor 5). The search is accent-sensitive here and accent-free on the grading page. |

### Assignments and grading (incl. video review): 80/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | A clean filter bar at 1280 (tch-grading-1280.png). With a lesson link, the class is said three times (note, picker, sentence) and there are two ways to clear it, "Show every class" and "Reset filters" (tch-assign-link-1280.png). |
| Information hierarchy and usability | 15 | 4 | 12 | At 1280 the queue sits under its filters. At 390 no piece of work is on the first screen (Major 4). |
| Animation and interaction (from code) | 15 | 4 | 12 | 180 ms exit and 140 ms chips. The page enters in 320 ms on every visit (Minor 7). |
| Functional completeness | 15 | 4 | 12 | Filters and the open work are in the address; Back, Escape and "Back to grading" return to the exact list; a stale link is explained; a video in the link opens the review; one Try again. But the "To grade" chip counts video rows while the home does not (Minor 1), and the typed search goes into the URL (Minor 8). |
| Navigation and discoverability | 10 | 5 | 10 | The strongest return path in the portal: a history entry per piece of work, "Grade the next one" replaces it, and a reload reopens the same list. |
| Responsive behaviour | 8 | 3 | 4.8 | tch-grading-390.png: two tab strips, chips in two rows and three stacked fields. The count sentence is under the tools button and the first card is below 844 px (Major 4). |
| Accessibility | 7 | 4 | 5.6 | `aria-pressed` chips, a live search count, labelled selects, and `aria-current` on the child's video. |
| Performance | 5 | 4 | 4 | Search and order are memoised over rows already read; one column was added. |
| Design consistency | 5 | 4 | 4 | Filter labels look different here and on Resources. The context note says "Show every class" here and "Clear the link" on three other pages (Minor 15). |

### Class page, in-lesson tools, materials: 74/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One filled "Give points", a one-sentence HUD and one-line resource rows (tch-class-1280.png, tch-resources-1280.png). The calendar chrome above the lessons repeats "Register not marked" three times within 170 px (Minor 17). |
| Information hierarchy and usability | 15 | 3 | 9 | At 1280 the class page's lessons start at y 760: header, HUD, tabs, a three-row legend, controls and two rows of chips come first. |
| Animation and interaction (from code) | 15 | 4 | 12 | Nothing new animates. The class page enters in 320 ms on every visit. |
| Functional completeness | 15 | 3 | 9 | The context contract exists on six pages but the class page's own links do not use it: "Open attendance", "Open Assignments" and "Open Resources" are all bare (Major 3). Resources' class filter is not kept in the URL (Minor 16). Language support's failed state is fixed. |
| Navigation and discoverability | 10 | 4 | 8 | Page names are consistent and the class page lights Home. The breadcrumb "Classes" lands on Home (Minor 19). |
| Responsive behaviour | 8 | 4 | 6.4 | No 390 shot of the class page, resources or journal this round. R2's class-375 was acceptable; not re-verified. |
| Accessibility | 7 | 4 | 5.6 | The context note is `role="status"`; selects are labelled; delete actions are named. |
| Performance | 5 | 4 | 4 | The class filter runs over ids already read. |
| Design consistency | 5 | 4 | 4 | Two label styles for one action ("Clear the link" / "Show every class"). Filter labels differ from grading's. |

### Teacher navigation: 83/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Nine calm entries with a visible lit state. |
| Information hierarchy and usability | 15 | 4 | 12 | Still no "My classes" home in the menu. The class page borrows Home. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged marker glide, which respects the motion level. |
| Functional completeness | 15 | 5 | 15 | Every teacher route now lights an entry (`/teacher/classes/*`, `/teacher/recorder/*`). The dead "Homework calendar" shortcut is gone. |
| Navigation and discoverability | 10 | 4 | 8 | The crumb root is "Teacher" while the menu says "Home". "Classes" on the class page links to the home (Minor 19). |
| Responsive behaviour | 8 | 4 | 6.4 | The 390 header and tabs fit (tch-attendance-390.png). |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, a labelled nav and 44 px targets. |
| Performance | 5 | 4 | 4 | Pure matching. |
| Design consistency | 5 | 4 | 4 | Crumb and menu name the same place differently. |

## 5. Findings, most severe first

No Blockers.

**[Major] 1. Every time the register opens, focus lands in the search box.**
- **Evidence:** tch-register-390.png, tch-register-1280.png and tch-register-readfail-390.png all show the search ringed, with a caret at 390. This is the code, not the harness, as R4 suspected. `SheetContent` (`AttendanceDrawer.tsx:630`) has no `onOpenAutoFocus`, so Radix auto-focuses the first tabbable that is not a link (`node_modules/@radix-ui/react-focus-scope/dist/index.mjs:81`, `focusFirst(removeLinks(getTabbableCandidates(container)))`). For a teacher the first two controls are links ("Lesson report", "Who's speaking"), so the `Input` at `:794-800` takes focus, and `select: true` selects it.
- **Why it matters:**
  - A keyboard user presses the advertised "1" for Present. The "1" goes into the search, and the list becomes "No child matches that search".
  - On Android, a focus on open inside the tap's user activation usually raises the on-screen keyboard over half the register and its Save bar. I could not test a device.
  - It happens on the daily task, every time.
- **Fix:** on this `SheetContent`, `onOpenAutoFocus={(e) => { e.preventDefault(); (listRef.current?.querySelector<HTMLElement>('[data-register-chip][tabindex="0"]') ?? titleRef.current)?.focus(); }}`. That focuses the first child's chosen mark when there is a list, else the `SheetTitle` with `tabIndex={-1}`, and never the search. Render the search only when the read succeeded and there are children; it is pointless over "The register could not be loaded".
- **File:** `src/components/admin/class/AttendanceDrawer.tsx`.

**[Major] 2. On a phone the register still shows about 2.5 children per screen (R4 Major 3, carried).**
- **Evidence:** tch-register-390.png:
  - The header (title, two-line description, 76 px link cards, search, three-line hint) ends at y 325.
  - Each row is about 113 px, because the name always sits above a full-width picker (`:845` `flex-wrap` with `:868` `w-full sm:ml-auto sm:w-auto`).
  - The Save bar starts at y 686.
  - Visible: Nguyễn Hoàng Phương Thảo Nguyên Khánh Linh, Trần Gia Bảo, and half of Lê Minh Châu.
  - The keys hint shows only because the harness reports a fine pointer. A real phone saves about 40 px, which still gives about three children.
- **Why it matters:** 16 children means five or six screens of scrolling, each 45 % chrome, mid-lesson. The round's own target was six children at 375 × 812.
- **Fix, below `sm`:**
  1. The description is one line ("Sunflowers · Mon 30 Nov · 10:53").
  2. The two links become one row of compact 44 px buttons with one-word labels ("Report", "Speaking"), so nothing wraps.
  3. The tap hint is shown until the first tap of the visit (a per-viewer localStorage flag, number only), then hidden.
  4. The search is an icon button that expands.
  5. In the Save bar, the sentence shows only when `unsavedCount > 0` or there is a failure.
  6. Rows: name and picker on one line where the name fits (`grid-cols-[minmax(0,1fr)_auto]`, picker segments about 72 px), with the name allowed to wrap onto two lines instead of the picker dropping below.

  Prove it with a 375 × 812 capture using a coarse pointer.
- **File:** `AttendanceDrawer.tsx` (`:643-669`, `:791-829`, `:845-889`, `:949-988`).

**[Major] 3. The class and lesson context is built on six pages but almost nothing passes it.**
- **Evidence:**
  - Assignments, Resources, Leaderboard, Smart upload, Journal and Vocabulary audit now read `?class=` / `?session=` (`teacherPageContext.ts`, `PageContext.tsx`).
  - A grep for links carrying either parameter to those pages finds one: the hero's "Homework to grade" (`TeacherDashboard.tsx:178`).
  - The class page's own links are bare: "Open attendance" goes to `/teacher/attendance` (`TeacherClassDetail.tsx:341`), and the Materials tab offers "Open Assignments" and "Open Resources" without `?class=` (`:432-433`).
  - The home omits a materials link "because Resources has no class filter" (`TeacherDashboard.tsx:170-173`). It has one now ("For class", `TeacherResources.tsx:379`).
  - `NowNext.tsx:18-20` documents "materials, homework" links that do not exist.
- **Why it matters:** the continuation brief's Teacher row asks to "carry class and session into grading, assignments, materials, assessments, lesson tools and reports" and to demonstrate it through the UI. As built, a teacher reaches the context only by typing an address, and picks the class again on every tool.
- **Fix:**
  - Class page: "Open Assignments" goes to `/teacher/assignments?tab=grade&class=${id}`. "Open Resources" goes to `/teacher/resources?class=${id}`. "Open attendance" goes to `/teacher/attendance?session=<today's lesson of this class>` when there is one, else `/teacher/attendance`.
  - Hero `lessonLinks`: add `{ label: "Materials", to: /teacher/resources?class=<class> }`. For a running lesson, add `{ label: "Leaderboard", to: /teacher/leaderboards?session=<id> }`, which opens Live.
  - Correct the two comments.
- **Files:** `src/pages/TeacherClassDetail.tsx`, `src/pages/TeacherDashboard.tsx`, `src/components/teacher/day/NowNext.tsx`.

**[Major] 4. Grading on a phone: no piece of work on the first screen.**
- **Evidence:** tch-grading-390.png. Two tab strips, title and description, four chips on two rows, and three full-width fields (Search, Show class, Order). The count sentence at y 808 is cut by the tools button ("oldest fi…"). The first card is below 844 px.
- **Why it matters:** a teacher opens "To grade" to grade. On a phone the first screen answers nothing.
- **Fix, below `sm`:**
  - Keep only Search visible. Fold Show class and Order into a "Filters" disclosure whose summary names the active ones ("Every class · oldest first").
  - Put the count sentence above the filters.
  - Hide the page description below `sm`.
  - Target: the first card's child name visible at 390 × 844.
- **Files:** `src/components/teacher/HomeworkGradingList.tsx` (`filterBar` `:725-755`, `viewBar`), `src/pages/TeacherAssignments.tsx:77`.

**[Minor] 1. The home's "to grade" count still differs from the list's.**
- **Evidence:** tch-grading-twins-1280.png shows the chip "To grade 2", with the sentence "1 of them is a video". The chip counts video rows (`HomeworkGradingList.tsx:761`, `waiting.length`), while the home leaves video homework out (`TeacherDashboard.tsx:220-237`). So "1 to grade" on the home opens a list that says 2.
- **Second cause:** the class sets differ. The list grades every class the teacher ever had a session in (`HomeworkGradingList.tsx:128-162`). The home counts active roster plus cover classes (`useTeacherClasses`, `teacherAccess.ts:87-140`). RLS may narrow the list; that is unverified.
- **Fix:** the chip counts text work (`waiting.filter((w) => !isVideoWork(w)).length`), and the sentence keeps "and 1 video for the video review". The lead decides one class source for both and names it as a query change.

**[Minor] 2. The register action does not follow the register's note on the home.**
- **Evidence:** the hero and timeline use `LessonActions`, which knows no note (`LessonActions.tsx:57-70`). A register whose save failed reads "Mark attendance" there and "Open and try again" on the attendance page (`TodayRegisterList.tsx:102-107`).
- **Fix:** pass `note` into `LessonActions` and label the register `note?.action ?? (marked ? check : mark)`.

**[Minor] 3. "Finish and save" opens the sheet; it does not save** (`teacherDay.ts:50`, tch-register-draft-390.png). Say "Finish marking" or "Open to finish". The sentence under it already explains the rest.

**[Minor] 4. The register's search is accent-sensitive.**
- **Evidence:** `AttendanceDrawer.tsx:369-371` uses `toLowerCase().includes`. Typing "nguyen" finds no "Nguyễn". The grading search folds accents and đ (`teacherPageContext.ts:267-276`).
- **Fix:** filter with `foldForSearch`. The register search is the one used in class on a phone.

**[Minor] 5. "Not saved" names two states in two tones.**
- **Evidence:** under a child just tapped it is warn with a dashed circle (`:855-859`, using `REGISTER_WORDS.failed`). On a failed save it is a danger badge with an alert icon (`:937`). Same word, told apart by colour and icon only.
- **Fix:** under the child say "Changed" (the bar already says "N changes not saved"). Keep "Not saved" for a failed save.

**[Minor] 6. Every mark tap re-renders the whole attendance page.**
- **Evidence:** `writeDraft` calls `changed()` on every write (`registerDraft.ts:205-215`). `useRegisterNotes` subscribes the page through `useSyncExternalStore` with a version number (`RegisterNote.tsx:41-43`, `TeacherAttendance.tsx:57-63`). So every tap re-renders `TeacherAttendance`, the drawer a second time, and `GlobalCalendar` when "Other days" is open.
- **Fix:** call `changed()` only when a draft's count or an outcome changes, or derive a snapshot string of the page's notes so equal snapshots do not re-render.

**[Minor] 7. Assignments and the class page enter in 320 ms on every visit** (`TeacherAssignments.tsx:73`, `TeacherClassDetail.tsx:312`). Both are repeated daily, and the teacher budget is 200 ms. Pass `enter={false}`, as the home and attendance page do.

**[Minor] 8. The typed search goes into the address.**
- **Evidence:** `q=` (`teacherPageContext.ts:215-216`). What a teacher types is usually a child's name. It lands in browser history and, on a reload, in the CDN's request log. Elsewhere the house keeps names off the device ("ids and mark words, never a name"; "a number only, never a name").
- **Fix:** keep `q` in `location.state` or this tab's sessionStorage, and leave view, sort, page and class in the URL. Or ask the owner.

**[Minor] 9. The classroom-tools button covers content on phones.**
- **Evidence:** tch-home-ta-390.png (the first class name), tch-payroll-390.png (Projected Total 2.700.000 ₫ and Lost Income 270.000 ₫), tch-grading-390.png (the count sentence), tch-attendance-390.png (the Later row's action). `ClassroomToolsLauncher.tsx:193` is `fixed bottom-4 right-4 h-14 w-14`.
- **Fix (lead, shell):** when the launcher is mounted, give the main column `pb-24 md:pb-0` so the last row and every figure can scroll clear.

**[Minor] 10. The hero's composition at 1280.**
- **Evidence:** tch-home-1280.png. Buttons are right-aligned (x 481-866) with an empty left half. The links under them start at x 313. "Edit profile" floats at y 226 between the title and the meta line.
- **Fix:** from `lg`, put the actions on the lesson's left edge under the badge (one column, one reading line), or beside the time from `lg`. Move Edit profile to the page foot or align it to the title's baseline.
- **File:** `NowNext.tsx:113-160`.

**[Minor] 11. The TA's greeting splits her name.**
- **Evidence:** tch-home-ta-390.png, "Good afternoon, Lê / Thị Hồng Nhung" (the balanced title wrap). Not truncated, but a person's name is broken over two lines.
- **Fix:** wrap the name in a `whitespace-nowrap` span, or put a phone-only break after the comma.
- **File:** `TeacherDashboard.tsx:533`.

**[Minor] 12. A failed read still shows a focused search box** above "The register could not be loaded" (tch-register-readfail-390.png). See the fix in Major 1.

**[Minor] 13. The row's spoken name leaves out why a save failed.** `TodayRegisterList.tsx:165-168` includes `note.word` but not `note.sentence`. A screen reader hears "Not saved. Open and try again" without the reason the eye sees. Append the sentence for `kind === "failed"`.

**[Minor] 14. Three confirmations of one save, and the Seal can overstate.**
- **Evidence:** a success toast (`:224`), a 660 ms Seal on a 2.2 s card (`showSeal.tsx`), and "Saved at". The Seal says "Register complete" even when the server kept some marks because of proof, or refused to mark the lesson held (`:202-206`, `:516`).
- **Fix:** drop the success toast (keep the warning toasts), and skip the Seal when `kept` or `heldRefused`.

**[Minor] 15. One action, two labels.** The context note's way out is "Clear the link" on Journal, Leaderboard and Vocabulary audit (`clearLabel=`), and "Show every class" on Assignments and Resources. "Link" is the builder's word, not the teacher's. With a lesson link, Assignments also offers "Reset filters" beside it (tch-assign-link-1280.png). Use "Show every class" everywhere, and drop the note's button when the filter bar's Reset is shown.

**[Minor] 16. Resources' class filter is page state** (`TeacherResources.tsx:97`), so Back or a reload loses a class picked by hand. That is unlike grading. Keep it in `?class=` with `withClass`.

**[Minor] 17. Calendar chrome on the class page.**
- **Evidence:** tch-class-1280.png y 520-715. A three-row legend, the "1 register not marked" chip, a "1 wrong length" chip (not explained to a teacher), Class and Teacher filters on a page about one class, and status filter chips. "Register not marked" appears three times; the week grid starts at y 760.
- **Fix (lead, `GlobalCalendar`):** on a class page, hide the Class filter, fold the legend behind "Key", pass `showRegisterChip={false}`, and word the length chip ("Length differs from the timetable") or keep it admin-only.

**[Minor] 18. Stale comments.** `TodayRegisterList.tsx:26-27` says the time of a save is not shown (it is, from this device). `NowNext.tsx:18-20` promises a materials link that does not exist.

**[Minor] 19. Breadcrumb and menu disagree on the class page.** tch-class-1280.png shows "Teacher › Classes › Movers Sparks (Tue/Thu)", where "Classes" goes to the home (`breadcrumbs.ts` PARENT_PAGES) and the menu lights Home. Say "Home › Movers Sparks (Tue/Thu)" for a teacher, or add a "My classes" entry. The second option would also lift navigation's hierarchy score.

## 6. What is genuinely good and must not be lost

- **The register's data path.**
  - It is the same `mark-attendance` call with the same batch, with one caller.
  - "Saved" in any form appears only after `onSuccess`.
  - A failed save keeps the marks on screen, says why in `role="alert"`, and turns Save into Try again, which re-sends exactly what is shown.
  - Save is disabled while any save of that register is on its way, even one started before the sheet was last closed.
  - "The server took it after all" is detected by a re-read, not guessed.
- **Kept marks done properly.** Ids and mark words only. They are put back only onto a read that succeeded, only where the server still holds the mark they were changed from, never past the proof lock, and re-checked when proof arrives late. They are dropped after 36 hours. The close question now tells the truth (closing keeps them; Discard removes them; Keep editing is focused).
- **One vocabulary file** (`copy/teacherDay.ts`) with the two words defined so they never overlap ("not marked" vs "not saved"). The calendar now reads it. "Lesson held" claims only what the data knows.
- **The attendance page reads today once.** The calendar opens on request and stays open across a reload.
- **The fade remembers each lesson.** A state fades once when it truly changes, across lists and pages, and never on a revisit.
- **Grading's address contract.** A history entry per piece of work; "Grade the next one" replaces it; Back, Escape and "Back to grading" return to the exact list; a stale or beyond-500 link is explained instead of opened; a video in the link goes to the video review; one Try again for one failure.
- **Video matched by `student_id`,** with "This child" said in words beside the stronger edge.
- **TA gating by `staffType`:** a TA sees nothing new.

## 7. What I could not judge and why

- **Motion:** from code only. Every capture forces reduced motion.
- **The on-screen keyboard (Major 1):** the focus is certain from Radix's code. Whether a given Android or iOS browser raises the keyboard from it needs a device.
- **The sheet's own Saving, Still saving, failed, Try again and "kept on this device from earlier" states:** not captured. Only the queue's draft row (tch-register-draft-390.png) and the failed read were. The lead's ledger reports the failed-save path observed.
- **The video dialog with two children of one name:** tch-grading-twins-1280.png shows the list, not the dialog. "This child" was judged from code.
- **Dark mode** of the attendance page, register, grading, class page and materials: only the home was captured dark. It holds: the cream filled button and the badges keep their contrast.
- **The class page, resources and journal at 390:** no captures.
- **The grading list's class set:** whether RLS narrows it to the home's needs a live query (Minor 1).

## 8. What it would take to reach the bars

- **Register (95):**
  - Major 1 (first focus) brings accessibility to 4, and to 5 with Minor 5 and a keyboard-walk capture.
  - Major 2 brings responsive to 4, and to 5 with a 375 × 812 capture showing six children.
  - Craft 5: the 390 header compacted and the link labels not wrapping.
  - Motion 5: one confirmation, not three (Minor 14).
  - Functional 5: Minors 4 and 14, and captures of the saving, slow, failed and kept states.
- **Home (95):**
  - Functional 5: Majors 3 and 4, and Minors 1 and 2.
  - Craft 5: Minors 9, 10 and 11.
  - Navigation 5: Major 3.
  - Consistency 5: one time-range format and Minor 2.
- **Attendance page (95):**
  - Craft 5: Minor 9 and a lighter draft row (one badge plus one sentence).
  - Functional 5: Minor 3, and the draft count checked against the server.
  - Performance 5: Minor 6.
  - Consistency 5: Minor 2.
  - Navigation 5: a keyboard-walk capture.
- **Grading (90):** Major 4 brings responsive and hierarchy to 4 (about 86). Minors 1, 7, 8 and 15 lift functional, motion and consistency.
- **Class page and materials (90):**
  - Major 3 brings functional to 4.
  - Minor 17, so the lessons are in the first screen, brings hierarchy to 4.
  - Minors 7, 15 and 16, plus 390 captures.
- **Navigation (90):** a "My classes" entry, or at least the crumb fix (Minor 19), brings hierarchy and consistency up. That plus one more 5 reaches 90.
