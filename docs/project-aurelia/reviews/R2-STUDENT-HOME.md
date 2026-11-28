# R2-STUDENT-HOME: independent re-review of STU-HOME after the corrective round

Reviewed: the current head (`f879eb1a`, which contains `aurelia/stu-home-r2` at `ef8d4b70`), the corrective diff `git diff 560eee25 aurelia/stu-home-r2 -- src/` (16 files), the merged STU-DOING / STU-LOOKING changes to the homework card, the schedule tab and the analytics pop-up, and the eleven screenshots in `scratchpad/aurelia/review/r2/`. Motion is judged from code, not seen (reduced motion forced in every screenshot). No database or network service was queried. Navigation is not re-scored (separate round).

## 1. Verdicts

- Student home, teen and junior (Split): **76/100 - NEEDS REFINEMENT** (was 70)
- Student home, young and early: **76/100 - NEEDS REFINEMENT** (was 67)
- The learning journey and progress ring: **77/100 - NEEDS REFINEMENT** (was 74)

The blocker is gone and most of R1 is genuinely fixed. None reaches 95, and each still has a category at 3: a failed or loading points read still prints 0 on the home (the class wallet), the badges still read a query with no failure state, and the journey's step numbers contradict its own level labels in every teen and junior screenshot.

## 2. Scoring

### 2.1 Student home, teen and junior

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Junior at 1280 no longer overlaps: main ends ~1140 px, aside ~1010 px, class block starts below both (student-junior-1280.png); teen calm and balanced in light and dark. Held back by the journey nodes "3 / 4" printed beside "Level 5 / Level 6" (student-teen-1280.png aside, y 870-930). |
| Information hierarchy and usability | 15 | 4 | 12 | Homework is first after the greeting on both phones; counts said once; Up next once. "Daily check-in: Open your homework page" is not a link (DailyChallengesCard.tsx:86-90, no `onChallengeClick` passed); the teen finish line repeats the status sentence ("Everything is handed in." above "You're up to date.", student-teen-empty-1280.png). |
| Animation and interaction (from code) | 15 | 4 | 12 | Page entrance once per child and tab (`useEnterOnce`, BandHome.tsx:176), skeleton has none, Welcome per child per day; but `StudentWallet` carries `hec-page-enter` (StudentWallet.tsx:62) and replays on every tab return and teen view switch; ring/journey memory is per page load, not per day. |
| Functional completeness | 15 | 3 | 9 | Paused reads now show the skeleton (fixed), but the class wallet prints "Points 0" for a loading or failed points read (StudentDashboard.tsx:467 -> ClassWallets.tsx:29 -> StudentWallet.tsx:83) on the junior home and the teen class table. |
| Navigation and discoverability | 10 | 4 | 8 | "All homework" from Also open; the switch now honest; the class table still lands below the whole split, far from the switch that opened it. |
| Responsive behaviour | 8 | 4 | 6.4 | Clean at 375 and 1280; 1024 not rendered but sound from the grid (see Verified a). |
| Accessibility | 7 | 4 | 5.6 | Switch is a labelled group of `aria-pressed` buttons (TeenHome.tsx:206-221); Up next out of the aside landmark; journey numbers are `aria-hidden`. The Achievements tab loses its only h1 when the points read fails (StudentDashboard.tsx:508-509). |
| Performance | 5 | 3 | 3 | The second `get_student_homeworks` RPC (`achievementData`, StudentDashboard.tsx:234-260) still runs on every home load in every band; teen and junior never show its result on the home. |
| Design consistency | 5 | 4 | 4 | Hero due date now matches the cards' `dateLine`; but teens still meet kid titles in the level-up moment and the profile card (Finding 3). |
| **Total** | | | **76** | |

### 2.2 Student home, young and early

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Both sit in the centred 48 rem column; Pip beside the greeting on early, beside the card on young desktop, under it on a narrow phone (student-young-375.png). The young week path with two stops floats in an otherwise empty card (student-young-1280.png y 710-910). |
| Information hierarchy and usability | 15 | 4 | 12 | Early: "Open my homework" ends at ~518 px of the 812 px first screen, Listen at ~580, both clear of the bar (~720) (student-early-first-screen-375.png). Young: button at ~565 px on the phone. "Your week" / "This week" clash resolved by the new title. |
| Animation and interaction (from code) | 15 | 4 | 12 | StarJar drops once per child per page load (StarJar.tsx:264-274), accessible name "420 stars"; the wallet entrance replays on remount (as 2.1). |
| Functional completeness | 15 | 3 | 9 | Jar and badges wait for an answered points read (fixed), but the badges' other inputs come from `achievementData`, which swallows every error and returns 0 (StudentDashboard.tsx:240-257): a failed read shows "First Steps: not earned". Wallets print 0 as in 2.1. |
| Navigation and discoverability | 10 | 4 | 8 | Four big doors on early, unchanged; Me / More on young. |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow; `flex-col-reverse` under 420 px keeps the card first. The shell's assistant button (outside this package) sits on Pip's line on the early first screen (x 385-430, y 690-735). |
| Accessibility | 7 | 4 | 5.6 | 72 px early targets, Listen on the hero and the video door, StarJar named. |
| Performance | 5 | 4 | 4 | Nothing new queried. |
| Design consistency | 5 | 3 | 3 | In the two bands that put Vietnamese under everything, these are still English only: the date eyebrow (HomeGreeting.tsx:86, 119), the hero's due badge (NextThing.tsx:49-54, `en()` only), badge names, rules and "3 earned" (AchievementBadges.tsx catalogue; `badges.earnedCount` rendered with `viClassName="hidden"`). |
| **Total** | | | **76** | |

### 2.3 The learning journey and progress ring

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Ring, figures and the vertical line are well made in light and dark (student-teen-dark-1280.png). |
| Information hierarchy and usability | 15 | 3 | 9 | The open nodes print their position in the list, `number={i + 1}` (JourneyPath.tsx:251), so the journey reads "3 Level 5", "4 Level 6" (student-teen-1280.png, student-junior-1280.png "3 Scholar Knight / Level 5"). Two different numbers beside one level on the one widget that is about levels. |
| Animation and interaction (from code) | 15 | 4 | 12 | Draw once per id, Calm draws, Off instant, breath only with a loop slot; still per page load, so every app open redraws from 0. |
| Functional completeness | 15 | 4 | 12 | Teen titles gone from ring and journey; "Supreme Scholar" no longer repeats above 10 (ProgressPanel.tsx:32-35); "no points yet" only after an answered read. |
| Navigation and discoverability | 10 | 4 | 8 | n/a beyond its place. |
| Responsive behaviour | 8 | 4 | 6.4 | Stacks cleanly at 375. |
| Accessibility | 7 | 4 | 5.6 | `role="img"` label with level and XP; `<ol>` with `aria-current="step"`; the state words a screen reader hears ("Done", "Next", "Later") are the English defaults for every band (JourneyPath.tsx:117-118, no `stateWords` passed). |
| Performance | 5 | 4 | 4 | No queries. |
| Design consistency | 5 | 4 | 4 | Leaf for growing, brass only for the current node. |
| **Total** | | | **77** | |

## 3. Findings (most severe first)

1. **[Major] A loading or failed points read still prints 0 on the home: the class wallet.** Evidence: `StudentDashboard.tsx:467` `classPoints = Number(pointsSummary?.classes?...?.all_time ?? 0)` is passed with no readiness check to `ClassWallets.tsx:29` (junior, young, early homes) and `TeenHome.tsx:286` (class table), and `StudentWallet.tsx:56, 83` prints "Points 0" and "You can withdraw up to 0" while the points summary is still out or has failed (the wallet's own cash read is separate and does have states). Why: a child with 420 points sees 0 in their bank, the exact truth failure R1 finding 8 named; R2 fixed the four places R1 listed and missed this one. Fix: give `ClassWallets` a `ready`/`failed` pair from `HomeData.levelAnswered` / `levelError`; while not answered render `SkeletonCard`; on failure render nothing (the progress column already shows the ErrorState with Retry); in `TeenHome.tsx` pass the same and render `StudentWallet` only when answered. Files: `src/components/student/home/ClassWallets.tsx`, `TeenHome.tsx`, `StudentDashboard.tsx`.

2. **[Major] The journey's step numbers contradict its levels.** Evidence: `src/components/fx/JourneyPath.tsx:251` `OpenNode number={i + 1}`; ProgressPanel builds the steps from `level - 1` (ProgressPanel.tsx:113-116), so at level 4 the open nodes say "3" and "4" beside "Level 5" and "Level 6" (student-teen-1280.png, student-teen-dark-1280.png, student-teen-error-1280.png, student-junior-1280.png, both 375 shots). Why: a teen reads "3 · Level 5" as an error in the one widget about their level; a junior sees "3 Scholar Knight / Level 5". Fix (add-only, fx owner): an optional `marker?: ReactNode` on `JourneyStep`, drawn by `OpenNode` instead of `i + 1` when set; `LevelJourney` passes the level number (`marker: n`). For teen, with the marker equal to the level, the title can stay "Level N" or become the caption. Files: `src/components/fx/JourneyPath.tsx` (fx), `src/components/student/home/ProgressPanel.tsx`.

3. **[Major] Teens still meet the kid titles, one tap or one level-up away.** Evidence: `home/LevelGate.tsx:54` prints `title` (from `getLevelTitle`, BandHome.tsx:196 passes `data.levelTitle`) in the level-up moment over the home for every band, teen included; `ProfileShareCard.tsx:87, 110` puts "Quiz Warrior" on the teen's Achievements-tab card; `LevelProgressRing.tsx:208` shows it on the teen's inactive landing (InactiveStudentLanding.tsx:86, whose own sentence carefully uses `inactive.keptTeen` without the title). Why: R1 finding 6 was about teen credibility; the home is clean but the moment that celebrates a level, the most emotional frame, still calls a 15-year-old "Brain Master". Fix: in `LevelGate.tsx` pass `title` only when `band !== "teen"`; give `ProfileShareCard` and `LevelProgressRing` an optional `hideTitle` (or `band`) prop and set it from `useAgeBand()` for teens.

4. **[Major] The badges read a query that cannot fail and so reports 0.** Evidence: `StudentDashboard.tsx:234-260`: the `achievementData` queryFn ignores the RPC's and the count's `error` (`data` null -> `submissions = []`, `count` null -> 0), has no `isError`, and `home.achievement` uses `|| 0` (lines 457-461). The young home (YoungHome.tsx:217-228) and the Achievements tab (lines 510-523) gate only on the points read. A failed read therefore draws "First Steps / Complete your first homework: not earned", "Perfect Week: not earned". It also counts only `status === "graded"` (line 244) under a rule that says "Complete your first homework": in student-young-1280.png the week path shows "Colours worksheet" ticked while "First Steps" is locked (data-dependent, but the rule and the count disagree in code). Why: a failed read looks like nothing earned, on the home of a 7-year-old. Fix: throw on `error` inside the queryFn (the query is otherwise unchanged), expose `achievementError`, and in YoungHome / the Achievements tab render the skeleton while loading and the ErrorState with Retry on failure; either count submitted-or-graded or reword the rule to "Get your first homework marked". Hand the count question to the owner if the rule is theirs.

5. **[Minor] Daily check-in tells the child to open the homework page but is not a way there.** Evidence: student-junior-1280.png "Daily check-in / Open your homework page / +1 XP"; `DailyChallengesCard.tsx:86-90` makes the row clickable only with `onChallengeClick`, which JuniorHome.tsx:141 does not pass. Fix: render the check-in title as a `Link` to `/student/assignments` when not done (that visit is what `recordHomeworkVisit` records, StudentAssignments.tsx:20-23).

6. **[Minor] Wallet entrance replays.** `StudentWallet.tsx:62` has `hec-page-enter`; the wallet remounts on every tab return and every teen switch to "Class table". Fix: drop the class there (the Page carries the one entrance).

7. **[Minor] English-only lines in the bilingual bands.** Early/young: date eyebrow (HomeGreeting.tsx:119), due badge (NextThing.tsx:49-54: `en()` only; early first screen shows "Due Fri 27 Nov" with nothing beneath while the rest of the card has Vietnamese), badge names/rules and "3 earned" (AchievementBadges; student-young-1280.png y 960-1150), the wallet (StudentWallet, "My bank", "Points"). Fix: `Bi` for the due badge and the earned count, a Vietnamese date line for early/young, Vietnamese names in the badge catalogue (copy pass).

8. **[Minor] The teen finish line says the same thing twice.** student-teen-empty-1280.png: status "Everything is handed in." then the card "You're up to date." 160 px below. Fix: in `HomeGreeting.useStatusLine` return null for `todo === 0` on junior/teen (the finish line is the sentence), or drop the card's line and keep the Seal.

9. **[Minor] The early class line mixes periods.** `useClassmates.ts:42` sums this month's board points (`THIS_MONTH`, line 26) while its header (line 5-6) says all-time, and the jar above it shows the child's all-time total, both as "stars" with no period (student-early-375.png "420 stars" / "Our class has 3730 stars"). Fix: correct the comment and say "this month" in `class.stars`, or sum `all_time`.

10. **[Minor] Achievements tab with a failed points read has no h1.** StudentDashboard.tsx:508-509 replaces the `headingAs="h1"` badges with an ErrorState (h2/div). Fix: `ErrorState as="h1"` there, or a visible h1 "Achievements" above the state (builder already noted this).

11. **[Minor] Still open from R1 g: the demo tour is `role="dialog"` with no focus move, no Escape, and its framer entrance ignores Calm** (WelcomeTour.tsx:199). Fix: focus the Next button on open, Escape closes, follow `useMotionLevel` as InactiveStudentLanding now does.

12. **[Minor] Performance unchanged.** The `achievementData` RPC (above) runs for teen and junior where nothing on the home uses it. Fix: `enabled: !!studentId && (band === "young" || activeTab === "achievements")`, or derive the count from the shared homework query (a query change: needs the lead's go-ahead, as the builder said).

## 4. R1 findings: status

| R1 # | Finding | Status | Evidence |
|---|---|---|---|
| 1 Blocker | Junior 1280 challenges card ~1,000 px over the class block | **Fixed** | `h-full` gone (DailyChallengesCard.tsx:59-62); challenges sit beside Up next in an `items-start` grid (JuniorHome.tsx:139); student-junior-1280.png: no overlap, class block starts at ~1190 px below both columns. |
| 2 | Paused read showed finish line / "no points yet" | **Fixed** | StudentDashboard.tsx:188-189 (`homeworkReady` = data present and no error; loading = neither); NextThing.tsx:65-79 error first, then skeleton unless ready; ProgressPanel.tsx:51-55 "none" only when `levelAnswered`. |
| 3 | Red "Missed" (schedule), red "Missing" (quest log) | **Fixed** (by STU-LOOKING) | StudentScheduleCalendar.tsx:235-241 "Not handed in" in ink-soft, line 402; QuestLogTab.tsx:52-53 neutral "Not handed in"; Absent stays red with its word (QuestLogTab.tsx:168-170). |
| 4 | Hero hid an overdue due date | **Fixed** | NextThing.tsx:46-54 neutral "Due Fri 27 Nov" for past; on screen in every shot. R1 asked to keep it hidden for early; the builder shows it there too (as a fact for the grown-up) - acceptable, but English only (Finding 7). |
| 5 | Early hero under the bar | **Fixed** | student-early-first-screen-375.png: button bottom ~518 px, Listen ~580, bar from ~720. |
| 6 | Teen kid titles in the journey | **Fixed on the home; partly overall** | ProgressPanel.tsx:32-35, 77-81; still in the level-up moment, profile card and inactive ring (Finding 3). |
| 7 | Challenges promised unpaid XP; "Homework hero" done with no homework | **Fixed** | Only the check-in carries "+1 XP" (StudentDashboard.tsx:291), paid at useLoginChallenge.ts:106-112 and 126-136; Homework hero only with open work or a hand-in today, done only on a submission dated today (StudentDashboard.tsx:278-307); Class champion never done, not counted (lines 308-319, DailyChallengesCard.tsx:54). |
| 8 | Failed/loading points showed Level 1 / 0 XP / 0 stars | **Partly** | Achievements tab, profile card, young badges, early jar, inactive landing all gated now; the class wallet still prints 0 (Finding 1); badges' other inputs still 0 on failure (Finding 4). |
| 9 | Inactive landing: family name, tuition for all, English, Calm ignored | **Fixed** | InactiveStudentLanding.tsx:62 `givenName`; 67-69 Grown-ups for non-teens; every string through `Bi`; 47-53 follows the motion level. (Kid title on its ring for teens: Finding 3.) |
| 10 | Welcome per account, not per child | **Fixed** | HomeGreeting.tsx:109 `scope={"student-home:" + studentId}`. |
| 11 | Page entrance on every tab return, twice on first load | **Fixed** | BandHome.tsx:176-182 `useEnterOnce`; StudentDashboard.tsx:44 skeleton `enter={false}`, 56-59 `TabPage`. (StudentWallet's own entrance: Finding 6.) |
| 12 | StarJar replays | **Fixed** | StarJar.tsx:264-274; label "{n} stars" (line 283). |
| 13 | "Supreme Scholar" repeated above 10 | **Fixed** | ProgressPanel.tsx:33 `level > 10` -> "Level N". |
| 14 | Repeated figures | **Fixed** | "XP to go" once (ProgressPanel.tsx:86-95); "N other things" young only (NextThing.tsx:106); finish line hides next class for junior/teen (NextThing.tsx:153-154). New repetition on the teen finish line: Finding 8. |
| 15 | Teen switch incomplete tab pattern | **Fixed** | TeenHome.tsx:206-221. |
| 16, 17 | Nav More sheet, group names | Not re-scored (navigation round) | |
| 18 | Unguarded localStorage; duplicated onFeatureBadge | **Fixed** | StudentDashboard.tsx:72-74, 324-332; WelcomeTour.tsx guarded open and close. |
| 19 | Greeting on two forced lines | **Fixed** | HomeGreeting.tsx:89-100 one line "Good morning, Anh". |
| R1 a | Ring, journey, counts true | **Yes**, except the step numbers (Finding 2). |
| R1 e | Motion ignored Calm in tour scroll and inactive landing | **Fixed** for both (WelcomeTour.tsx scroll; InactiveStudentLanding.tsx:47-53); the tour's own framer entrance still ignores Calm (Finding 11). |
| R1 f | Achievements query has no error branch | **Not fixed** (Finding 4). |
| R1 g | Tour English only, storage unguarded, dialog without focus | Partly: Vietnamese and storage fixed; focus not (Finding 11). |
| R1 h | Up next twice, announced inside the aside | **Fixed** | Rendered once: JuniorHome.tsx:140, TeenHome.tsx:246; young and early do not render it. |
| R1 perf | Second `get_student_homeworks` call | **Not fixed** (Finding 12; builder's stated reason: no query changes allowed). |

## 5. Verified in code

**(a) Junior cannot overlap or stretch at 1024 / 1280 / 1440: Yes.** `Split` is a plain 12-column grid from `lg` (Split.tsx:66), main 8 / aside 4, each `min-w-0 space-y-*`, no fixed heights. Nothing under the junior home uses `h-full`, `h-screen` or absolute positioning except the WeekPath spine (young only, inside its own relative box). The Up next / challenges row is `grid items-start` with `lg:grid-cols-2` only when both exist (JuniorHome.tsx:139), so neither stretches; at 1024 each column is ~300 px, the challenge rows wrap text (`break-words`) and keep "+1 XP"/"Done" `whitespace-nowrap`. ClassBlocks and ClassWallets sit outside the Split, full width. Screenshot at 1280 confirms (student-junior-1280.png). 1024 and 1440 were not rendered; judged from code.

**(b) Finish line / "Nothing left today" / "no points yet" only after a successful read: Yes.** Homework: `homeworkReady` requires data and no error (StudentDashboard.tsx:188); NextThing shows ErrorState on error and the skeleton whenever `!ready` (NextThing.tsx:65-79), so FinishState (line 154) is unreachable before an answer; the status sentence returns null unless ready (HomeGreeting.tsx:39); EarlyHome's wave needs `homework.ready` (EarlyHome.tsx:113); OtherWork needs ready (HomeSections.tsx:19). Points: "after your first points" only when `levelAnswered` (= data !== undefined and no error) and no hero (ProgressPanel.tsx:51-55; Achievements tab 549-550). A paused query keeps `data === undefined`, so it is the skeleton.

**(c) No Level 1 / 0 XP / 0 stars for a failed or loading points read: No.** Gated correctly: ProgressRing (ProgressPanel.tsx:40-56), journey (103), young ribbon (YoungHome.tsx:167) and badges (206-216), early jar (EarlyHome.tsx:93-108), Achievements badges and profile card (StudentDashboard.tsx:508-553), inactive landing (InactiveStudentLanding.tsx:85-124), LevelGate (`ready`). Not gated: the class wallet on every band's home and in the teen class table prints "Points 0" (StudentDashboard.tsx:467 -> StudentWallet.tsx:83; Finding 1). The star jar's 0 after an answered read with no row is a true 0.

**(d) No red / late / missed / missing about the child's own homework; Absent stays red: Yes.** Home: NextThing badge warn or neutral only (NextThing.tsx:46-54), HomeworkCard and homeworkLook carry no overdue tone or "late" (grep), WeekPath plain dates. Schedule tab: "Not handed in" in ink-soft (StudentScheduleCalendar.tsx:240, 402), a past day with unhanded homework gets the amber `warn` tint (line 213), not red. Analytics quest log: neutral "Not handed in" (QuestLogTab.tsx:52-53). HomeworkDetailDialog: no late/danger (grep). Attendance: Absent in `text-hec-danger` with the word "Absent" (QuestLogTab.tsx:168-170); the schedule shows only "In class" and no absence at all. The homework load failure is a red ErrorState panel (student-teen-error-1280.png), a system error, not a judgement of the child; accepted as in R1.

**(e) Daily challenges.** Shown XP figures: only "+1 XP" on the daily check-in (StudentDashboard.tsx:291; DailyChallengesCard.tsx:84, 122-123). Paid by `useLoginChallenge.ts:106-112` (`daily_login_rewards.xp_awarded: 1`) and `:126-136` (`point_transactions points: 1`, only when the child has an active enrolment), triggered by StudentAssignments.tsx:20-23. "Done" sources: check-in = `hasCheckedHomeworkToday && hasClaimedToday` from the streak read (StudentDashboard.tsx:294; hook lines 65-73), and a loading/failed streak read defaults to not done; Homework hero = a submission whose `submitted_at` is today in Hanoi time from the answered homework read (278-283, 305); Class champion = never done, `tracked: false`, shown only on a day with a session, with its start time (308-319). Each is derived from something the page truly knows. Small gaps: the hook's "today" is the device's day (`dayjs().format`, hook line 19), not Hanoi, and `lessonToday` compares device days (StudentDashboard.tsx:284).

**(f) Teen: no child-level titles, mascot unless chosen, emoji or confetti: Yes on the teen home; No across what the teen reaches from it.** Home: ring has no title line, journey "Level N" (ProgressPanel.tsx:32-35, 77-81); Pip only if chosen (MascotCompanion `silent`, R1-verified `showPip`); no emoji in any home file, Wallet, Leaderboard or LessonOverviews (grep for emoji code points: none); no confetti (only GradeCelebration elsewhere). Kid titles remain in the level-up moment over the teen home (LevelGate.tsx:54), the Achievements-tab profile card (ProfileShareCard.tsx:87, 110) and the inactive landing ring (LevelProgressRing.tsx:208): Finding 3.

**(g) Welcome once per day per child, never blocks; nothing replays on re-render, tab switch or refetch: Yes, with one exception.** Welcome: `useFirstArrival(\`student-home:${studentId}\`, userId)` decides once per mount from a Hanoi-day record (Arrive.tsx:44-63; HomeGreeting.tsx:109); children are never delayed and no `pointer-events` is set (Welcome.tsx:9-11, 88-118). Page entrance once per child and tab (BandHome.tsx:176-192; StudentDashboard.tsx:56-59), none on the skeleton (line 44). Ring, journey, CountTo remember per id (unchanged); StarJar once per child (StarJar.tsx:264-274). A refetch keeps the components mounted, so nothing replays. Exception: `StudentWallet`'s own `hec-page-enter` (StudentWallet.tsx:62) replays on every remount (Finding 6). Ring/journey memory is per page load, so reopening the app redraws from 0 (unchanged, fx-owned).

**(h) "Up next" rendered once: Yes.** JuniorHome.tsx:140 and TeenHome.tsx:246, in the main column at every width; no CSS-hidden copy; not inside the aside landmark. Young and early do not render it.

## 6. Fresh look, per band

- **Teen.** Credible for a 14-year-old: one-line greeting, one status sentence, a serious hero with a neutral date, four compact cards, a ring with figures and no title, journey as numbers (except the mismatched node numbers). Phone: greeting, hero (top of the first screen), Also open, Up next, then progress: right. Split balanced (main ends ~1270, aside ~1140 at 1280). Dark holds: leaf ring brightens, brass node and links readable; the header's "Install" shows a light box (shell, outside the package). Error state: red panel with Try again, Also open and the status sentence withdrawn, progress and Up next still shown: correct. Empty: Seal finish card, but the sentence is said twice. A single Up next row stretched across 750 px puts the time far from the class name; minor.
- **Junior.** Fixed and balanced at 1280; the challenges now sit as a quiet hairline section beside Up next; class podium and "Near you" full width below. Phone order: greeting, hero, Also open, Up next, challenges, progress, journey, week, class: homework first. Titles appropriate for the band.
- **Young.** Inviting: big serif hero with Vietnamese under every label, Pip beside the card on desktop and under it on a narrow phone, level ribbon under the greeting, medallions, week stickers, podium with "You: 420 points". Weak spots: two-stop week path floating in a wide card; English-only badge names and count; "First Steps" locked while a worksheet shows handed in.
- **Early.** Inviting for a 6-year-old with a parent: Pip waves beside "Hello, Anh / Xin chào, Anh", one big homework button with Vietnamese and Listen on the first screen, stars jar, stickers, one class line. The due date badge and the date eyebrow are English only in the band most dependent on Vietnamese; the shell's assistant button sits on Pip's line on the first screen (outside this package: it should not be offered to the early band at all).

## 7. Genuinely good: keep it

- Every "done" and "nothing here" is now gated on an answered read; paused queries show the shape, not success.
- The challenge card tells only what the code pays and only marks done what the page knows; the untracked lesson row is an honest reminder with its time.
- The junior composition (challenges beside Up next, class below) and the teen composition; homework first on every phone.
- Entrance-once (`useEnterOnce`), per-child Welcome, StarJar memory: each with a clear key.
- The inactive landing's rewrite: given name, money behind Grown-ups, Vietnamese, motion levels.
- The schedule and quest-log wording ("Not handed in", neutral) with Absent kept red.

## 8. Could not judge

- Motion: from code only. 1024 and 1440 widths: from the grid rules, not rendered. The teen Class table view, the level-up moment, the Achievements tab, the inactive landing and the demo tour were not rendered.
- Whether the young fixture's "First Steps" state is the data's or the code's: the count rule (graded only) is code; the specific submissions are fixture data.
- Contrast was judged by eye. Real phone heights with browser chrome: the fold judgement assumes 375 x 812.
