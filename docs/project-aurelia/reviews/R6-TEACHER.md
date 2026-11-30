# R6-TEACHER: the teacher portal, round 6 (after C2 TCH)

Reviewer: independent and read-only. I built none of this. I read the code in the `aurelia/cont` worktree at code HEAD `800907af`. The C2 TCH merge is `ff04e949`, which I diffed against its first parent. I also read the later C2 ADM calendar change (`PremiumCalendar` / `GlobalCalendar`) and the lead's navigation fix `4ddd7818`. Screenshots: `scratchpad\aurelia-cont-shots\r6\teacher\*.png`, compared with `...\r5\teacher\`. They use made-up data with reduced motion forced, and 390 px is a phone frame. The fixture's odd times are not defects.

I ran only the two permitted suites: `register-draft.test.mjs` passed 91 of 91 and `teacher-pages-c1.test.mjs` passed 72 of 72. Both mostly read the source, so a green run shows the wiring is present, not that it renders. I ran no tsc, vite, dev server or database query. **I judged motion from the code; I did not see it.**

## 1. Verdict

- Teacher home: 89/100 - NEEDS REFINEMENT (R5 86, bar 95)
- Attendance page: 89/100 (89.4) - NEEDS REFINEMENT (R5 86, bar 95)
- Register sheet: 85/100 - NEEDS REFINEMENT (R5 80, bar 95)
- Assignments and grading, incl. video review: 82/100 - NEEDS REFINEMENT (R5 80, bar 90)
- Class page, in-lesson tools, materials: 80/100 - NEEDS REFINEMENT (R5 74, bar 90; hierarchy still 3)
- Teacher navigation: 80/100 - NEEDS REFINEMENT (R5 83, bar 90; the drop is a defect R5 missed, not a regression)

C2 did honest, careful work, and all four R5 Majors are fixed in code. Three of them are also visible in this round's screenshots:

- Focus now lands on the first child's mark, never the search: tch-register-390.png, tch-register-readfail-390.png.
- A phone register shows about 7 children per 390 × 844 screen even with the fine-pointer hint (R5: 2.5).
- The home hero and the class page carry the class and the lesson to the pages that read them.
- A phone's first grading screen shows the first child's name: tch-grading-390.png, y 719.

The save path is untouched. The register's draft now belongs to the signed-in person, and the search is out of the address.

Nothing passes, for these reasons:

1. **The register still ends every save with a 700 ms Seal on a 2.2 s card, at Full and at Calm.** The house rule for teachers is "nothing above `tab` on a repeated task (marking, points, attendance)" (MOTION_SYSTEM.md:61, :105). This is the one place the motion check fails.
2. **The teacher's "homework submitted" notification opens Assignments on the Create tab,** with no class and no work. Yet the notification carries both `class_id` and `submission_id`.
3. **The class page's lessons are still at the fold at 1280.** Two rounds in a row this keeps the class page's hierarchy at 3.
4. **The evidence is thin where the bar is 95:**
   - The R6 `tch-register-1280.png` shows the attendance page with no sheet open.
   - There is no 375 × 812 coarse-pointer capture.
   - The sheet's saving, still saving, failed and kept states were never captured.
   - The class page, Resources and Journal were never captured at 390.

## 2. Checks the lead asked for

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes** | `AttendanceDrawer.tsx:339-356`: the "saved" outcome is set only in `onSuccess`. The success toast now appears only when the sheet was closed mid-save (`!mountedRef.current`). `:725-734`: the Seal runs only after `mutateAsync` resolved, and not when marks were kept or held was refused (`:410-415`). The batch mapping and the `mark-attendance` invoke are byte-identical (`:313-319`, unchanged in the `ff04e949` diff). `saveAllMutation` has one caller. No teacher file adds `setQueryData` or an optimistic write (grep). |
| TA restrictions | **Yes, unchanged** | The hero's four links exist only when `teacherProfile?.staffType === "teacher"` (`TeacherDashboard.tsx:183-196`). tch-home-ta-390.png shows no links under the hero. A TA keeps what they had: the same `teacher` role, mark attendance in the window, and "N to grade" in Needs you, also present in R5's TA capture. The class page's new "Open the Journal" goes to a menu page a TA already reaches. |
| Absent red with its word | **Yes** | `MarkChip.tsx:18`: X icon, the danger tone, and the word "Absent". The new compact phone picker keeps icon and word for every option (`:212-226`). Unchosen options are ink-soft (tch-register-390.png); the chosen one takes its tone with a `ring-current`. |
| Teacher motion ≤ 200 ms on repeated tasks | **No: one exception** | Within budget: the sheet at 200 ms (`:850`), marks at 140, `StateChange` at 200 / 140 / 0, the launcher's step-aside at 140 ms transform (off at Off and reduced motion), and the class page and Assignments with no entrance (`enter={false}`). The exception: the **register Seal** plays after every save (`showSeal`, `Seal.tsx` ring 420 + tick 240 + pulse, about 700 ms, on a 2.2 s card). Calm keeps it (`Seal.tsx:7, :36`), and it is not gated by `momentGate` (two registers, two Seals). See Major 1. Minor: the grading card's exit animates `height` and `paddingBottom` (`HomeworkGradingList.tsx:915`). |
| Class and lesson context on every link that leads to a page reading it | **Mostly** | Carried now: the hero (`TeacherDashboard.tsx:186-194`: roster `?tab=roster`, Resources `?class=`, grading `?tab=grade&class=&session=`, Leaderboard `?session=` while running), the class page (`TeacherClassDetail.tsx:245` today's open register; `:452-454` Assignments, Resources, Journal `?class=`), and the register links (by id). **Missed:** the bell's `homework_submitted` → bare `/teacher/assignments`, which lands on Create (`NotificationBell.tsx:131-132`; Major 2). Smart upload and Vocabulary audit read `?class=`, but nothing links to them except the menu (Minor 9). |

## 3. R5 finding → state

| R5 finding | State in R6 | Evidence |
|---|---|---|
| Major 1: first focus in the search box | **Fixed** | `onOpenAutoFocus` (`AttendanceDrawer.tsx:596-621`) focuses the first chosen mark, else the title; a late list takes the focus once. tch-register-390.png: row 1's Present ringed, no caret anywhere. tch-register-readfail-390.png: title focused, no search. |
| Major 2: about 2.5 children per phone screen | **Fixed** (target met, claim not) | tch-register-390.png: 7 whole children and part of an eighth before the Save bar, with the fine-pointer keys hint showing. C2's "10 or more" is not what the capture shows: a long name takes 4 lines, a stored Late takes 2 × 2. R5's target of six is met. 375 × 812 coarse was not captured. |
| Major 3: context not passed | **Fixed for the named links**; one entry missed | See section 2. New Major 2 (the bell) and Minor 9. |
| Major 4: no work on the first grading screen on a phone | **Fixed** | tch-grading-390.png: sentence above Search, one "Filters · Every class · oldest first" button, first card's name at y 719. |
| Minor 1: home count ≠ list | **Fixed** | One class read (`HomeworkGradingClasses.tsx`). Both count written work only. tch-grading-twins-1280.png: "To grade 1 … Also 1 video for the video review, listed here too." The widened read has a cost (Minor 4). |
| Minor 2: register action ignores the note | **Fixed** | `LessonActions.tsx:57` `note?.action ?? …`, passed by the hero and the timeline. |
| Minor 3: "Finish and save" | **Fixed** | tch-register-draft-390.png "Finish marking". |
| Minor 4: accent-sensitive search | **Fixed** | `nameMatchesSearch` with `foldForSearch` (`:78-83`). |
| Minor 5: "Not saved" two meanings | **Fixed** | "Changed" under a child (`:145-150`, `teacherDay.ts:42`). |
| Minor 6: page re-render per tap | **Fixed** | `writeDraft` notifies only on a count change (`registerDraft.ts:239-251`); `RegisterRow` memo; sheet and calendar memoised (`TeacherAttendance.tsx:94-129`). |
| Minor 7: 320 ms entrance on Assignments and the class page | **Fixed** | `enter={false}` everywhere (`TeacherAssignments.tsx`, `TeacherClassDetail.tsx:262, 284, 300, 330`). |
| Minor 8: search in the address | **Fixed** | `q` is list state; an old `?q=` is read once and removed (`HomeworkGradingList.tsx:146-159`). |
| Minor 9: tools button covers content | **Partly** | It steps aside while a phone scrolls down (`ClassroomToolsLauncher.tsx:177-210, 233`). On the first screen it still covers: tch-home-390.png "Open attenda[nce →]" (y 787), tch-home-ta-390.png the first row's Mark attendance, tch-payroll-390.png the "₫" of Projected Total and Lost Income's figure, tch-grading-390.png the first card's corner. Minor 1 below. |
| Minor 10: hero composition | **Fixed** | tch-home-1280.png: actions on the lesson's left edge; "Edit your profile" at the foot. |
| Minor 11: TA name split | **Fixed** | tch-home-ta-390.png: "Good afternoon," / "Lê Thị Hồng Nhung". |
| Minor 12: search over a failed read | **Fixed** | tch-register-readfail-390.png. |
| Minor 13: failed reason not spoken | **Fixed** | `TodayRegisterList.tsx:170-174`. |
| Minor 14: three confirmations; Seal overstated | **Partly** | Toast gone while open; no Seal when kept or not held. The Seal itself breaks the teacher motion rule (Major 1). |
| Minor 15: "Clear the link" vs "Show every class" | **Partly** | Assignments fixed. Still "Clear the link" on Journal (tch-journal-1280.png), Leaderboard (`TeacherLeaderboards.tsx:261`), Vocabulary audit (`:164`) and every problem note (`PageContext.tsx:99`). |
| Minor 16: Resources class not in URL | **Fixed** | `TeacherResources.tsx` derives `classFilter` from `?class=`; `pickClass` writes it. |
| Minor 17: calendar chrome on the class page | **Partly; now Major 3** | Key folded behind "Key: what the colours and icons mean" (C2 ADM). The Class and Teacher filters, "1 register not marked" (twice) and an unexplained "1 wrong length" remain. The first lesson's block starts at y 885 of 900 (tch-class-1280.png). |
| Minor 18: stale comments | **Fixed**; one new | `TeacherDashboard.tsx:615` still says the class tabs "are not deep-linkable yet" (Minor 8). |
| Minor 19: crumb "Teacher › Classes" → home | **Not fixed** | tch-class-1280.png; `breadcrumbs.ts:33`. |
| R5 §8: lighter draft row; draft count checked against the server | **Not done** | tch-register-draft-390.png: two badges and two sentences before the action. `useRegisterNotes` counts the draft alone (`RegisterNote.tsx:77-79`). |
| R5 §8: one time-range format | **Not done** | Hero "16:09 – 17:39"; rows "11:29 / to 12:29" (tch-home-1280.png). |

## 4. Scores

### Teacher home: 89/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One reading line down the hero, actions at its left edge, and Edit profile out of the header (tch-home-1280.png). At 390 the tools button covers "Open attendance →" on the first screen (tch-home-390.png y 772-828), and the TA's first Mark attendance (tch-home-ta-390.png). The fourth hero link wraps alone ("Leaderboard", y 596). |
| Information hierarchy and usability | 15 | 5 | 15 | NOW card, one filled action, then Needs you naming each register; the phone's one-line summary. |
| Animation and interaction (from code) | 15 | 5 | 15 | No entrance; `StateChange` once per state per lesson; the NowLine moves by transform every 30 s. |
| Functional completeness | 15 | 5 | 15 | Context links (teachers only), the register action follows the note, and one count source with one rule (R5's own bar for 5). |
| Navigation and discoverability | 10 | 4 | 8 | The hero carries class and lesson. The header bell's "homework submitted" lands on Create with no class (Major 2), and the crumb root elsewhere is "Teacher", not "Home". |
| Responsive behaviour | 8 | 4 | 6.4 | Phone order is right; the launcher covers first-screen content (Minor 1). |
| Accessibility | 7 | 4 | 5.6 | Labelled hero, `<time>`, a polite region, and "See them" moves focus. No keyboard walk captured. |
| Performance | 5 | 4 | 4 | The count now reads every session the teacher ever had (paged by 1,000) and sends every homework id of those classes in one GET (Minor 4). |
| Design consistency | 5 | 4 | 4 | Two time-range formats on one screen. |

### Attendance page: 89/100 (89.4)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | A clear queue (tch-attendance-1280.png). The draft row is still two badges and two sentences before its action (tch-register-draft-390.png). At 1280 the launcher overlaps the Done card's right edge (x 1200-1256, y 820-876). |
| Information hierarchy and usability | 15 | 5 | 15 | "Two registers need you · 1 finished, not marked · 1 open now" is read first. |
| Animation and interaction (from code) | 15 | 5 | 15 | No entrance, a 140 ms hover, and Done fades once. |
| Functional completeness | 15 | 4 | 12 | "Finish marking" is honest. A row's "2 changes not saved" is still the device's count, not checked against the server until the sheet opens. The outcome memory is per tab, not per person (Minor 12). |
| Navigation and discoverability | 10 | 4 | 8 | `?session=` opens the register once; `?calendar=open` keeps Other days. No keyboard-walk capture (R5's condition for 5). |
| Responsive behaviour | 8 | 4 | 6.4 | Full-width actions at 390; the launcher sits over the Later card (tch-attendance-390.png). |
| Accessibility | 7 | 5 | 7 | Each row is one button whose name now includes a failed save's reason; `aria-current` on the open one; the sr-only "Today" keeps heading order. Focus returns to the row when the sheet unmounts. |
| Performance | 5 | 5 | 5 | Today read once; no page re-render per tap. |
| Design consistency | 5 | 5 | 5 | The same register words and actions on the home, the queue and the sheet. |

### Register sheet: 85/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | At 390, one line per child with whole names, a compact header and a compact Save bar (tch-register-390.png). The proof lock breaks a short name ("Lê Minh / Châu", y 378-400). On open the untouched first row wears the brass current-row ring (Minor 3). No 1280 capture of the sheet this round. |
| Information hierarchy and usability | 15 | 5 | 15 | The badge, tally and Save answer "what will Save do"; "Changed" under a child; the sentence only when needed. |
| Animation and interaction (from code) | 15 | 4 | 12 | Sheet 200 ms, marks 140 ms, nothing replays. The 700 ms Seal after every save breaks the teacher rule (Major 1). |
| Functional completeness | 15 | 4 | 12 | The draft is per person, v1 drafts are dropped, the search folds accents, and the Seal is withheld when marks were kept or held was refused. The saving, still saving, failed and kept states in the sheet were still never captured. The outcome memory is per tab (Minor 12). |
| Navigation and discoverability | 10 | 4 | 8 | Links ask before leaving with changes, and Keep editing is focused. When the sheet was opened by `?session=` (from the home), closing returns focus to `<body>`. |
| Responsive behaviour | 8 | 4 | 6.4 | About seven children at 390 × 844 with the hint. The 375 × 812 coarse capture R5 asked for is missing. |
| Accessibility | 7 | 4 | 5.6 | First focus is right, and 1 / 2 / 3 work on open; radio groups and roving focus; `role="alert"`. On a failed read the focused title wears a ring like a text field, and "Try again" would be the useful focus (Minor 2). No keyboard-walk capture. |
| Performance | 5 | 5 | 5 | Memoised rows with stable handlers; one read. |
| Design consistency | 5 | 5 | 5 | "Changed" and "Not saved" are now distinct; the accent rule matches grading's. |

### Assignments and grading (incl. video review): 82/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | A clean phone first screen and a single note (tch-assign-link-1280.png). The chip says "To grade 0" when only video rows are listed under it (Minor 5). |
| Information hierarchy and usability | 15 | 4 | 12 | At 390 the answer sentence precedes the filters and the first child's name is on screen. Two tab strips, eyebrow and title still take the top 300 px. |
| Animation and interaction (from code) | 15 | 4 | 12 | No entrance; 140 ms chips; the Filters fold opens at once. The graded card's exit animates `height` and `paddingBottom` (`:915`), which the contract forbids (transform / opacity / clip-path only). |
| Functional completeness | 15 | 4 | 12 | Search out of the address, one count, filters folded on phones. The bell's "homework submitted" lands on Create, not on that work (Major 2). The list's spoken label says "oldest first" whatever the order (`:891`). |
| Navigation and discoverability | 10 | 5 | 10 | The address contract (history entry per piece of work, Back to the exact list) is intact; the search now survives Back without the address. |
| Responsive behaviour | 8 | 4 | 6.4 | tch-grading-390.png meets R5's target; the launcher covers the first card's corner; 375 not captured. |
| Accessibility | 7 | 4 | 5.6 | `aria-pressed` chips, `aria-expanded` Filters, a live search count. The order is wrong in the list label. |
| Performance | 5 | 4 | 4 | The class read now pages through every session the teacher ever had (Minor 4). |
| Design consistency | 5 | 4 | 4 | "Reset filters" here and "Clear the link" on three sibling pages (Minor 6). |

### Class page, in-lesson tools, materials: 80/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One filled "Give points" and a one-sentence HUD (tch-class-1280.png). The calendar chrome still repeats "Register not marked" twice above the grid. |
| Information hierarchy and usability | 15 | 3 | 9 | The first lesson block starts at y 885 of 900 at 1280: header, HUD, tabs, toolbar, two chips plus Class and Teacher filters on a one-class page, then the week header (Major 3). |
| Animation and interaction (from code) | 15 | 5 | 15 | No entrance in any state; the calendar view cross-fade is 140 ms; the Key disclosure 200 ms. |
| Functional completeness | 15 | 4 | 12 | Open attendance opens today's register, and Materials links carry `?class=`. The Materials tab is still only an empty state pointing away (`:443-458`). Leaderboard's hand-picked class is page state (Minor 10). |
| Navigation and discoverability | 10 | 4 | 8 | The crumb "Teacher › Classes ›" sends "Classes" to Home (Minor 7). |
| Responsive behaviour | 8 | 4 | 6.4 | **Provisional:** no 390 capture of the class page, Resources or Journal for the second round running. |
| Accessibility | 7 | 4 | 5.6 | The context note is `role="status"`; labelled selects; named delete actions. |
| Performance | 5 | 4 | 4 | Today's lessons come from the shared cache. |
| Design consistency | 5 | 4 | 4 | "Clear the link" (tch-journal-1280.png) vs "Show every class" (Resources, Assignments). |

### Teacher navigation: 80/100

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Nine calm entries with a clear lit state. |
| Information hierarchy and usability | 15 | 4 | 12 | Still no "My classes" in the menu; the class page borrows Home. |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged marker glide, which follows the motion level. |
| Functional completeness | 15 | 4 | 12 | Every teacher page stays lit with a query (`4ddd7818`). The bell sends a submitted piece of work to the Create tab, and a journal collaboration to an unfiltered Journal (Major 2). R5 missed this; it is not new. |
| Navigation and discoverability | 10 | 4 | 8 | The crumb root is "Teacher" while the menu says "Home"; "Classes" goes home. |
| Responsive behaviour | 8 | 4 | 6.4 | The 390 header and tabs fit. |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, a labelled nav, 44 px targets. |
| Performance | 5 | 4 | 4 | Pure matching. |
| Design consistency | 5 | 4 | 4 | The crumb and the menu name one place two ways. |

## 5. Findings, most severe first

No Blockers.

**[Major] 1. The register's Seal breaks the teacher motion rule on the daily task.**
- **Evidence:**
  - `AttendanceDrawer.tsx:725-734` calls `showSeal("Register complete")` after every successful save.
  - `showSeal.tsx:11-24` mounts a 2.2 s card.
  - `Seal.tsx` draws a 420 ms ring, a 240 ms tick and a pulse ending at 700 ms. Only motion level Off draws it finished (`:36`, "calm keeps it").
  - The Seal does not ask `momentGate`, so saving two registers in one visit plays two signature moments.
  - MOTION_SYSTEM.md:61: Teacher: "nothing above `tab` on a repeated task (marking, points, attendance)". The don't-list at :105 says the same; :29 allows one signature moment per screen visit.
- **Why it matters:** the brief asks for teacher motion of 200 ms or less on repeated tasks, and this is the one place it is broken. It happens on the most repeated act in the portal, several times a day. The row's "Saved at" note (200 ms fade, after the server) already confirms the save.
- **Fix:**
  - In `saveAndSeal`, call `showSeal` only when `claimMoment("register-complete:" + today)` grants it, so at most once per day. On every other save, rely on the row's note.
  - Give `showSeal` an `instant` option (finished mark with a 140 ms opacity fade, no draw, no pulse), and use it whenever the motion level is Calm, as Off already does.
  - Prove it with a normal-speed frame sequence of two saves in one visit.
- **Files:** `src/components/admin/class/AttendanceDrawer.tsx`, `src/components/fx/showSeal.tsx` (lead: shared fx).

**[Major] 2. The "homework submitted" notification opens the Create tab with no class and no work.**
- **Evidence:**
  - `NotificationBell.tsx:131-132`: `navigate("/teacher/assignments")`.
  - `TeacherAssignments.tsx:32-35`: a missing `tab` means `create`.
  - The notification's metadata carries `class_id` and `submission_id` (`supabase/migrations/20260307233057_…sql:77`), and teachers' bells fetch this type (`NotificationBell.tsx:66`).
  - The grading list opens a piece of work from `?submission=` (`teacherPageContext.ts:235-245`). It explains a link to work already graded, and sends a video to the video review.
  - `journal_collaboration` likewise goes to an unfiltered Journal (`:133-134`).
- **Why it matters:** a teacher told "Minh submitted homework for Flyers Comets" lands on a form for setting new homework. They must find Grade, then the class, then the child. This is the brief's "carry class and session into grading", on the entry a teacher uses most after the home.
- **Fix:**
  - `navigate(`/teacher/assignments?tab=grade${m.class_id ? `&class=${encodeURIComponent(m.class_id)}` : ""}${m.submission_id ? `&submission=${encodeURIComponent(m.submission_id)}` : ""}`)`. `cleanId` already rejects junk.
  - For `journal_collaboration` with a `class_id`: `/teacher/journal?class=…`.
  - Add a case to `teacher-pages-c1.test.mjs` asserting the bell's target carries `tab=grade`, `class` and `submission`.
- **File:** `src/components/NotificationBell.tsx` (shell: lead).

**[Major] 3. The class page's lessons are still at the fold (R5 Minor 17, carried; the reason hierarchy is 3 for a second round).**
- **Evidence:** tch-class-1280.png. Above the grid sit:
  - the toolbar (y 520-570);
  - "1 register not marked" and "1 wrong length" chips, the latter not explained to a teacher;
  - Class and Teacher filters on a page about one class;
  - "Register not marked" and "Scheduled" filter chips;
  - the "3 lessons · Key" line.

  The week header runs y 710-810 and the first lesson block begins at y 885 of 900. `TeacherClassDetail.tsx:401` passes `<GlobalCalendar role="teacher" classId={id} />` with no `showRegisterChip={false}` and no way to hide the class and teacher filters.
- **Why it matters:** a teacher opens a class page to see that class's lessons; the first screen is chrome. A category under 4 blocks the bar on its own.
- **Fix (lead, `GlobalCalendar` / `PremiumCalendar`):**
  - When `classId` is set: pass `showRegisterChip={false}`, hide the Class and Teacher filters (a `fixedClass` prop), and show the length chip only to admins (or word it "Length differs from the timetable").
  - On the class page, open the List (agenda) view by default for a teacher, so the next lessons are rows.
  - Target: the first lesson's class, time and state readable at 1280 × 900 and 390 × 844, proven by captures at both widths.
- **Files:** `src/components/schedule/GlobalCalendar.tsx`, `src/pages/TeacherClassDetail.tsx`.

**[Minor] 1. The classroom-tools button still covers first-screen content on phones (R5 Minor 9, partly fixed).** It now steps aside only after a downward scroll (`ClassroomToolsLauncher.tsx:189-210`). On arrival it covers:
- "Open attendance →" (tch-home-390.png y 787);
- the TA's first Mark attendance (tch-home-ta-390.png);
- the "₫" of Projected Total and Lost Income's figure (tch-payroll-390.png);
- the first grading card's corner (tch-grading-390.png).

A money figure must never be covered. **Fix:** below `md`, put the launcher in the top bar beside the bell (a 44 px icon button, same handler and label), keeping the round button from `md` up. Or start it tucked on arrival and bring it back on the first scroll up or on focus.

**[Minor] 2. On a failed read, the sheet focuses its title with a ring that reads as a text field.**
- **Evidence:** tch-register-readfail-390.png y 13-46: a 2 px outline hugs "Mark attendance".
- **Fix:** when `studentsFailed`, focus the ErrorState's Try again (the only action). Otherwise keep the title, but drop the visible outline for programmatic focus of a non-control (`focus:outline-none` without the `focus-visible:` ring on the `SheetTitle`, `AttendanceDrawer.tsx:857-861`).

**[Minor] 3. The untouched first child is drawn as "current" on every phone open.**
- **Evidence:** tch-register-390.png y 205-298: a brass ring round the row as well as the chip's ring. The row uses `focus-within:` (`AttendanceDrawer.tsx:133`), which matches the programmatic first focus even after a tap.
- **Fix:** `has-[:focus-visible]:ring-2 …` in place of `focus-within:`, keeping `data-[current]` for a tapped row.

**[Minor] 4. The home's to-grade count now reads more than it needs.**
- **Evidence:** the class read pages through every session the teacher ever had (`HomeworkGradingClasses.tsx:47-59`). The home then sends every homework id of those classes in one GET (`TeacherDashboard.tsx:237-253`, `.in("homework_id", homeworkIds)`). A long-serving teacher can have hundreds of homeworks, and 36-byte ids push the URL toward the proxy's limit. RLS (`hw_sub_teacher_all`, `is_teacher_of_class`) keeps the figure honest, and a failure says so; the cost is the request.
- **Fix:** count the way the list reads: `homework_submissions` with `select("id, homeworks!inner(class_id, submission_type)", { count: "exact", head: true })`, `.in("homeworks.class_id", classIds)`, the same submitted and ungraded filters, and video excluded on the embedded table. That removes the id list.

**[Minor] 5. "To grade 0" above a listed video.** When only videos wait, the chip says 0 (`HomeworkGradingList.tsx:785`) while the To grade view lists the video card ("No written work is waiting… Also 1 video…", `:759-777`). **Fix:** list video rows after the written work under their own small heading ("For the video review (1)"), so the chip counts exactly the cards under it.

**[Minor] 6. "Clear the link" remains on Journal, Leaderboard, Vocabulary audit and every problem note (R5 Minor 15, partly fixed).** tch-journal-1280.png; `TeacherJournalViewEnhanced.tsx:219`, `TeacherLeaderboards.tsx:261`, `PageContext.tsx:99`. **Fix:** "Show every class" everywhere (lead).

**[Minor] 7. Breadcrumb and menu disagree on the class page (R5 Minor 19, not fixed).** tch-class-1280.png "Teacher › Classes › …", where "Classes" goes to the home (`breadcrumbs.ts:33`). **Fix:** "Home › <class>" for a teacher.

**[Minor] 8. A stale comment.** `TeacherDashboard.tsx:615` says the class page's tabs "are not deep-linkable yet". They are (`?tab=`), and the hero links `?tab=roster`.

**[Minor] 9. Two context-reading pages are linked from nowhere with a class.** Smart upload and Vocabulary audit read `?class=`, but no link anywhere passes it (grep: only the menu). **Fix:** on the class page's Materials tab, add "Smart upload for this class" (`/teacher/smart-upload?class=`) and "Vocabulary audit" (`/teacher/vocabulary-audit?class=`). Better, make that tab a short list of this class's resources (the Resources read, filtered by `class_ids`) with these links under it, so the tab is not an empty state that points away.

**[Minor] 10. Leaderboard's hand-picked class is page state** (`TeacherLeaderboards.tsx:34-38`), lost on Back or a reload, unlike grading and now Resources. **Fix:** `withClass` into `?class=`.

**[Minor] 11. The proof lock breaks short names on a phone.** tch-register-390.png "Lê Minh / Châu" (y 378-400): the lock sits in the name column (`AttendanceDrawer.tsx:137-153`). **Fix:** render the lock inline after the last word (`<span className="whitespace-nowrap">{lastWord} <ProofLock/></span>`), or as a caption line under the name, so it takes no column width.

**[Minor] 12. The save outcome is per tab, not per person** (C2's own "Needs the lead" 5). `registerDraft.ts:181` `outcomes` survives a sign-out and sign-in on the same tab, so the next teacher can see the last one's "Saved at 14:32" beside a register. **Fix:** clear `outcomes` when the user id changes (from the auth provider), as the drafts are keyed now.

**[Minor] 13. The list's spoken name gives the wrong order.** `HomeworkGradingList.tsx:891` says "oldest first" whatever the order. Use `orderWords`.

**[Minor] 14. The graded card's exit animates layout** (`HomeworkGradingList.tsx:915`, `height` and `paddingBottom`). **Fix:** opacity and x only, or `clip-path`, and let the list close without animation.

**[Minor] 15. Carried from R5 §8:**
- The draft row is still two badges and two sentences (tch-register-draft-390.png). Keep one badge ("2 changes not saved") and one sentence.
- The row's count is not checked against the server before the sheet opens.
- The hero and the rows write time ranges two ways ("16:09 – 17:39" vs "11:29 / to 12:29").

## 6. What is genuinely good and must not be lost

- **The register's data path** is byte-identical and has one caller. "Saved" appears only in `onSuccess`. A sheet closed mid-save still gets its single toast, and `useMutation`'s own callbacks outlive the unmount. The Seal is withheld when the server kept marks or refused held.
- **First focus done right:** the first chosen mark, or the title, then the mark once the list or role arrives, and only if nothing else took focus. 1 / 2 / 3 work on open and never type into a field. A phone's search is a button that opens, focuses, and on close clears.
- **The phone register:** one line per child, a 44 px segmented control with icon over word, names never cut, a stored Late as a 2 × 2 block, the tap hint dropped after the first mark (a "1" in localStorage, no name), and the sentence in the Save bar only when it says something.
- **Drafts belong to a person:** a `v2:<user>:<session>` key, the user id checked inside the draft too, v1 drafts dropped unread, nothing kept when nobody is signed in.
- **One grading truth:** one class read for the list and the home, written work counted and videos said in words. The search lives in the list's state, never the address, while view, order, page and class stay there.
- **Context links built from the names the pages actually read** (`readPageContext`), with TA gating on the hero.
- **No entrance on any teacher working page.**

## 7. What I could not judge and why

- **Motion:** from code only; every capture forces reduced motion.
- **The register at 1280:** the R6 `tch-register-1280.png` shows the attendance page with no sheet (the sheet is in R5's capture). The 390 capture was retaken at 17:12 and the 1280 one was not. I cannot tell from code whether this is harness timing or a failure to open at `sm` and up. I found nothing in the C2 diff that differs by width on the opening path (`TeacherAttendance.tsx:66-74`). **The lead must recapture it before any register score above 85 is credible.**
- **375 × 812 with a coarse pointer** (no keys hint, tap hint gone after one mark): not captured, so the "9 or more" claim is unproven.
- **The sheet's saving, still saving, failed with Try again, and kept-from-earlier states:** never captured in any round.
- **Home count vs the list's chip:** the home and grading captures use different fixtures (3 vs 24), so equality is judged from code (one class read, one rule).
- **Dark mode** of everything but the home; **the class page, Resources and Journal at 390**.
- **Whether another, wider teacher SELECT policy on `homework_submissions` exists live** (policies OR): if one does, the home's widened class read would count other classes' work. This needs a live `pg_policies` check.

## 8. What it would take to reach the bars

- **Register (95):**
  - Major 1 brings motion to 5.
  - Minors 2, 3 and 11, plus a 1280 recapture, bring craft and accessibility to 5.
  - Captures of the four save states and a 375 × 812 coarse capture bring functional and responsive to 5. Minor 12 is also needed for functional.
  - A keyboard-walk capture is needed for accessibility and navigation.
- **Home (95):** Minor 1 (craft, responsive), Major 2 (navigation), Minor 4 (performance), one time-range format (consistency) gives about 98.
- **Attendance page (95):** the lighter draft row plus Minor 1 (craft); the draft count checked against the server, plus Minor 12 (functional); a keyboard-walk capture (navigation). That gives about 98.
- **Grading (90):** Major 2 and Minors 5 and 13 (functional), Minor 14 (motion), Minor 6 (consistency) and Minor 4 (performance) give about 90. Hierarchy 5 needs the two tab strips merged on phones.
- **Class page (90):** Major 3 (hierarchy 4 or 5), Minors 9 and 10 (functional 5), Minor 7 and 390 captures.
- **Navigation (90):** Major 2 (functional 5), Minor 7 and a "My classes" entry (hierarchy and discoverability 5).
