Where I am / next step: both Majors (N1, N2) and the Minors in my files are done (N3, N4, N5, N6, N7, N8, N10, the schedule's absent list), plus four smaller items from R6's "what it would take". They were code-reviewed at medium and its findings fixed, and they are committed on `aurelia/c3-stu`, one commit per file. `node scripts/pgtest/student-homework.test.mjs` passes 49/49. Nothing was type-checked or rendered here (shared machine). Next: the lead type-checks, renders the URLs below at 375 / 390 / 1280 with reduced motion, and integrates.

# C3 STU: the student portal, corrective round 3 (brief: R6-STUDENT.md)

Base: `9a75093c` (origin/main with C1 and C2). Presentation and flow only. Every write and every rpc and function call keeps its arguments byte for byte: the homework upsert, the early-bonus insert, the check-in insert and upsert, the enrolment request insert, the share rpcs, the profile and avatar updates, the wallet inserts and the Defend calls. Nothing is awarded in the browser. The one read whose failure path changed is the class catalogue's `classes` read, which now throws its `error` instead of returning `[]`. Its query is unchanged.

## One line per finding

- **N1 (Major)** On a phone (below `sm`) the sheet's pinned foot has two rows. The way back ("Back to my homework" / "Back to Home") is a quiet text button on its own row, as wide as its words. Below it, the one primary takes the full row width (`FOOT_PRIMARY`, the answer box's portalled `PRIMARY`, and a `w-full` slot), so no label is broken over two lines. Measured in code at 375 px (row 343 px): the widest label, "Send to my teacher" in the young scale (18 px), needs about 220 px. "Write my answer" with its pencil needs about 217 px, "See what's next" about 217 px and "Next homework" about 198 px. The Vietnamese lines are all under 150 px. Each state: writing (back + "Write my answer"), ready (back + "Send to my teacher" / "Send again"), sending (back + "Sending…"), saved with more open (back + "Next homework"), none left ("See what's next", with "Back to my homework" above it when the child came from the list), marked or loading (the way back alone). From `sm` it is one row, as before.
- **N2 (Major)** The class catalogue (`ClassCatalog.tsx`) has four states. Loading shows two card shapes (`SkeletonCard`, one spoken label). A failed read shows an `ErrorState` with Retry, "We couldn't load the classes." / "Nothing was changed. Check the internet and try again.", never the server's words. Empty shows `EmptyState kind="none"`: "No classes are open for joining right now." / "Ask at the front desk, or ask a grown-up to message the school. They will tell you when a class opens." Ready shows the cards on `Surface`, two columns from `sm` (three were too narrow beside the aside). Every string goes through `Bi` in sentence case: "Request to join", "Request sent", "When the class meets", "Ages 8-10", and the day names with "T2"… beneath for the bands that read Vietnamese. Icons are `aria-hidden`. The request dialog has a visible label and "Cancel" / "Send request". Its toasts use sonner with the student copy, and the server's message goes to the console. The fixed framer entrance is gone; the Page's own entrance follows the motion level.
- **N3** The check-in line is held, not said when the writes answer (`useLoginChallenge` exposes `checkInUnsaid` / `sayCheckIn`; the writes and their order are unchanged). The homework page says it 320 ms after no sheet covers the page: a sheet is open, or the list is still being read with a homework in the link. A child who leaves with the sheet open ("Back to Home") hears it as the page goes, but only when the next page is a student page. Writes that answer after the page has gone are said at once on a student page, so the line is never lost. The Vietnamese description appears only when `viBeneath`.
- **N4** No server words reach a child in student files. The house failed line plus `console.error` now covers MyWorkGallery (share, stop sharing; the success toast "Sent to your teacher" is bilingual too), SrsReviewDeck, StudentProfileEdit (profile, avatar), ProfilePictureUpload, LearningJourneyCard (staff only, English), ClassCatalog, and also DepositModal and WithdrawModal (child-facing, not in the review's list). Defend's two `ErrorState` bodies printed `error.message`. They now give the same next step as the toast. From the code review: the function's own refusals a child can meet ("not opened yet", "a test to finish", "being prepared", "already marked") each say what to do, with no Try again. In ProfilePictureUpload, the page's own checks (type, size, sign-in, HEIC) still say themselves. A 400 from the function says which pictures work, and a 401 says to sign in again.
- **N5** `GradeCelebration` is also mounted on Home (`BandHome`, beside the Page). It uses the same rule, the same `celebration_seen_<child>` record and the same one-moment-per-visit claim, so a grade is celebrated once on whichever page shows it first. It waits while Edit profile is open (`sheetOpen` from StudentDashboard). "See it" opens that homework from Home, so its way back is "Back to Home".
- **N6** One name for the schedule, "My classes" / "Lớp học của con" (the nav pill and the title). Sentence case for every student nav label and page title in the copy files: Class reports, My work, Class gallery, My videos, Picture reader, Defend my level, My lessons, My journals, My resources, Smart vocabulary. The same applies to the `Layout title` props in my pages. Defend's heading now comes from the copy. `pages/Schedule.tsx` and `lib/breadcrumbs.ts` are not mine (see below).
- **Schedule (M3 residue)** On a phone the "Absent · Mon 16 Nov" lines (Vietnamese beneath) sit ABOVE the month grid, where they are read without scrolling past it. Each absent cell keeps its danger tint and CircleAlert. From `sm` the cell prints "Absent" as before.
- **N7** The teen's "Handed in" is now said by HandInMoment's status line inside the sheet, like every band's. The Seal's own live region, which `showSeal` appends to `<body>` outside the modal, gets `aria-hidden="true"` for this call, so the words are said once and from inside the sheet. This is DOM-level; an option on `showSeal` would be cleaner (lead's file).
- **N8** RewardMoment (grade and level moments) keeps Tab and Shift+Tab inside its card's buttons ("See it", "Close"). A tap on the card no longer closes it (`stopPropagation`, `cursor-default`); the scrim, Escape and the buttons do.
- **N10** The schedule's today, tomorrow, past and future, and "the next class" time, now use the school's day (`todayKey()`, `nowBangkok()`), as WeekPath and the week strip do. The 90-day streak read keeps its device-day range (see below).
- **Home hierarchy (R6 2.1)** The "Due today / tomorrow" badge in Also open is the neutral clock badge. The hero keeps the warn tone, so it stays the most salient mark.
- **Consistency (R6 2.1 / 2.3)** The homework list's one filled button ("Start") is ink, like Home's hero and the sheet's foot. It is no longer brass.
- **m10 residue** StudentLedger ("30 Nov 2026, 13:11"), PointsBreakdownChart ("30 Nov") and AssignmentsList ("30 Nov 2026") now print day then month. The video pages are not mine (see below).
- Not done, not mine: N9 (install control, shell), N11 (Pip hops, fx), the sonner surface on Aurelia tokens (`ui/sonner.tsx`), the videos' "Nov 28".

## Preview (port 8091; phone frame `phone.html?w=<w>&h=<h>&q=<url-encoded query>`; F5 inside it is `document.getElementById('frame').contentWindow.location.reload()`)

1. **N1, the foot at 375 and 390, three bands.**
   - `http://localhost:8091/phone.html?w=375&h=812&q=screen%3Dstudent-homework%26homework%3Dhw-soon` (junior). Expected: "Back to my homework" on its own row at the left, as wide as its words. Under it, "Write my answer" with its pencil fills the row on ONE line. Type a line: "Send to my teacher" on one line. Send: "Sending…", the moment, then "Next homework" full width on one line.
   - Repeat with `%26born%3D2018` (young, 56 px targets) and `%26born%3D2020` (early). Each button shows English on one line with the Vietnamese centred on one line beneath, and no word is broken. Then repeat everything at `w=390&h=844`.
   - `q=screen%3Dstudent-homework-saved`: "Back to my homework" above "Next homework".
   - None left: `q=screen%3Dstudent-homework%26hw%3Done%26homework%3Dhw-soon`. Hand it in. Expected: "Back to my homework" above a full-width "See what's next".
   - Marked: `q=screen%3Dstudent-homework%26hw%3Dgrade1%26homework%3Dhw-gr0`. Expected: the foot holds only "Back to my homework".
   - From Home: `q=screen%3Dstudent-home%26born%3D2009%26persist%3D1`, then the hero's link. Expected: "Back to Home" above the primary.
   - At 1280, `?screen=student-homework&homework=hw-soon`: one row, the way back at the left and the primary at the right, as before.
2. **N2, the catalogue.** `phone.html?w=390&h=844&q=screen%3Dstudent-inactive` plus:
   - (nothing): two class cards with "Request to join" (outline). Days read "Tue", "Thu" ("T3", "T5" beneath with `%26born%3D2018`), plus "Ages 8-10" and "17:30 – 19:00". "Request to join" opens "Join Movers Sparks (Tue/Thu)?". "Send request" gives a toast "Request sent. The school will let you know.", and the card then says "Request sent" with a leaf tick.
   - `%26catalog%3Dfailed`: a danger panel "We couldn't load the classes." with "Try again". Nothing reads as "no classes".
   - `%26catalog%3Dempty`: "No classes are open for joining right now." and who to ask.
   - `%26catalog%3Dloading`: two card shapes that pulse slowly (still under reduced motion).
   - The same four on `screen%3Dstudent-demo`. Shoot after the font has loaded (R6 saw a blank, fallback-serif frame).
3. **N3, check-in.** In a fresh profile (the day's first visit), open `q=screen%3Dstudent-homework%26homework%3Dhw-soon`.
   - While the sheet is open: no toast.
   - Close it (X): about 0.3 s later "Today's sticker is on your week." appears, with no Vietnamese line for junior and with it at `born=2018`.
   - From Home: open the hero, then "Back to Home". The toast comes up on Home.
4. **N5, the grade on Home.** In a fresh tab, `q=screen%3Dstudent-home%26hw%3Dgrade-new`. Expected: the grade moment for "Unit 6 speaking card" (A) on Home.
   - "See it" opens it, and the foot says "Back to Home".
   - In the same tab, `screen=student-homework&hw=grade-new` shows no moment again.
   - `hw=grade1` / `grade3` on student-home now show it on Home too (expected).
5. **N8.** On that moment, tap the grade or the teacher's words: it stays. Tab and Shift+Tab move only between "See it" and "Close". A tap on the dark scrim closes it.
6. **N6 and the absent list.** `q=screen%3Dstudent-schedule` at 390. Expected: the pill and the title both say "My classes". Above the month: "Absent · <ddd D MMM>", in red with its icon, without scrolling past the grid. At 1280 (`?screen=student-schedule`) that line is not shown and the cell prints "Absent". Nav labels and titles read My lessons, My work, Class gallery, My videos, Defend my level.
7. **N7.** `q=screen%3Dstudent-homework%26homework%3Dhw-soon%26born%3D2009`. Hand in, then in the console: `document.querySelector('[data-hec-seal]')?.getAttribute('aria-hidden')` gives `"true"`. The sheet's sr-only status says "Handed in".
8. **Home and list.** `q=screen%3Dstudent-home%26born%3D2009` at 390: Also open's "Due tomorrow" is a neutral (sunken) clock badge. `q=screen%3Dstudent-homework` at 390: the first card's "Start" is ink, not brass.

## Needs the lead

- **Type-check** (I could not). Watch for:
  - `Surface as="li"` with a `key` (ClassCatalog)
  - the `BandHome` fragment and its new `sheetOpen` prop
  - `REFUSALS[detail]` with `detail` typed from `error.message` (StudentDefendLevel)
  - `en(card ? key : "handin.teen")` (HandInMoment)
  - `StudentCopyKey` imports in ProfilePictureUpload
  - the `say("success" | "error", WallsCopyKey)` helper in MyWorkGallery
  - `useRef` in useLoginChallenge
- **Suites:** `family-learning-navigation.test.mjs` mocks `useLoginChallenge` with only `recordHomeworkVisit`. StudentAssignments guards `checkInUnsaid` / `sayCheckIn` being undefined and imports nothing new, so it should pass unchanged. Please run it with `run.mjs`.
- **Your go needed (a read argument):** the schedule's 90-day streak read still uses the device's day (`dayjs().subtract(90)` / `dayjs()` in `StudentScheduleCalendar.tsx` queryFn). The grid now uses Hanoi, so near midnight on a device in another zone the streak can leave out "today's" lesson. The fix is `nowBangkok()` for both ends. I left it because the brief forbids argument changes.
- **Not my files:**
  - `pages/Schedule.tsx:36` says "My Classes" for a student, and should say "My classes". `lib/breadcrumbs.ts:85` names the dashboard's schedule tab "Schedule", while the pill and title say "My classes".
  - `fx/showSeal.tsx`: a `{ silent: true }` option (label `aria-hidden`) would replace HandInMoment's DOM `aria-hidden`.
  - `fx/PipImage.tsx`: two 0.45 s hops (N11).
  - The shell's install control (N9).
  - `ui/sonner.tsx` still styles toasts `glass-premium`, not the Aurelia surface.
  - `video-homework/{VideoProgressCard,ClassVideoWall}.tsx` print "Nov 28".
- **Staff-facing, left as is:** BillFreezePanel and FreeTrialPanel (admin, on StudentDetail) and TuitionCard (pages/Index.tsx, which redirects every role) still print server text in their toasts.
- `docs/project-aurelia/PREVIEW_SCREENS.md`: add `&catalog=empty|failed|loading` on `student-inactive` and `student-demo`.
- The request dialog is portalled, so it does not get the young scale's sizes, like every other dialog (pre-existing).
- Carried from C2, still not changed: a failed `daily_login_rewards` insert still runs the streak upsert (useLoginChallenge).

## Vietnamese drafts to read (all `draft: true`)

- `student.ts`:
  - `cat.loading` through `cat.sendFailed` (17 keys)
  - `fail.review`, `fail.profile`, `fail.avatar`, `fail.photo`, `fail.photoKind`, `fail.signedOut`, `fail.wallet`
  - `nav.schedule`, now "Lớp học của con" to match the title
- `studentWalls.ts`: `card.askSent`, `card.shareFailed`, `card.unshareFailed`
- `studentDefend.ts`: `defend.fail.notOpen`, `defend.fail.activeTest`, `defend.fail.preparing`, `defend.fail.graded`
