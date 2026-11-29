Where I am / next step: round 5 (HOMES-R5, R4-STUDENT-HOME corrections) committed on `aurelia/homes-r5` from `d6a3f30e`, see "Round 5" at the end. Written, not run: the lead type-checks and renders the fixtures listed there.

# STU-HOME (student home, onboarding and clean-up; A5 package S2 + the non-nav files of S1)

## 1. Screens

| Screen / tab / dialog | What was wrong | What changed | Loading | Empty | Failed | Ready | Phone form | Left |
|---|---|---|---|---|---|---|---|---|
| Home, junior (`JuniorHome`) | one column of same-weight cards; thin XP bar; most of 1280 px empty | `Page` workspace; `Welcome` greeting (school mark, date, "Good evening / Anh", one status sentence); `Split`: MAIN next thing, other open work (max 4 compact cards + "All homework" link), daily challenges, Up next; ASIDE "My progress" (`LivingRing` 144 px around the level, `CountTo` XP, "N XP to Level L+1"), the level `JourneyPath`, week strip + streak line; below: podium/neighbours, wallets | yes | yes | yes | yes | yes | "one homework would do it", streak freeze (no data) |
| Home, teen (`TeenHome`) | same; full name as title; progress a thin bar | same frame; switch "My progress / Class table" heads the aside; class table full width below the split (wallet above its board as before); recent lessons below | yes | yes | yes | yes | yes | approved feedback, CEFR panel, weekly trend (no data) |
| Home, young (`YoungHome`) | greeting came after the next thing; level ribbon showed Level 1 while loading | `Page` reading (centred); `Welcome` greeting with the level ribbon under it; then Pip + next thing, week path, medallion shelf, week strip, podium, wallets | yes | yes | yes | yes | yes | |
| Home, early (`EarlyHome`) | — | `Page` reading (centred); Pip, then `Welcome` greeting; doors, jar, week, class line, wallets unchanged | yes | yes | yes | yes | yes | |
| The next thing (`NextThing`) | bare "Finding your homework…" text; due as plain text | hero: eyebrow, title large in the serif, class, `StatusBadge` (warn for due today/tomorrow, neutral otherwise, none when past due), "N other things are open", one primary button with press feedback; loading = `SkeletonCard`; failed = `ErrorState` with retry | yes | finish line | yes | yes | yes | |
| Finish line (`FinishState`) | a plain card | designed raised panel, ink tick (young, junior) or Seal (teen), line in the serif, next class beneath | n/a | n/a | n/a | yes | yes | |
| Profile read (`StudentDashboard`) | "Loading your profile…" forever on a failed read | skeleton shaped like the home; failed or empty read = `ErrorState` "We couldn't open your page." + Retry (the query's own `refetch`); no child chosen = a plain instruction | yes | yes | yes | yes | yes | |
| Achievements tab | emoji tiles in a sideways strip, tooltips only; zeros while loading | `Page` workspace; medallions (earned: brass rim, ink icon, "Earned"; not yet: dashed outline, the rule in words); feature toggle is a real button (`aria-pressed`); skeleton while loading; profile card beside "How to earn XP" (`Split` 7-5) | yes | n/a | no (query has no error branch) | yes | yes | badge names/rules are English only (catalogue data) |
| Reports / My Classes / Grown-ups tabs | — | each framed in a `Page` (workspace / reading); headings now h1 | as before | as before | as before | yes | yes | |
| Not-yet-enrolled home (`DemoDashboard`) | fake class table with ranks and medals, fake challenges and timetable shown to real children | `PageHeader` "Welcome, {name}" + one sentence; "What you will find here" (five lines, no numbers); "Join a class" with the real `ClassCatalog` | catalogue's | catalogue's | catalogue's | yes | yes (find list first) | |
| Tour (`WelcomeTour`) | "Compete with classmates for the top spot!", emoji | three steps: your page, what you can do, join a class; dictionary words | n/a | n/a | n/a | yes | yes | |
| Inactive landing (`InactiveStudentLanding`) | "We've missed you!", "Your classmates are earning XP without you! 🔥", "N students are learning right now", "Compete…" | removed; honest welcome-back line; benefits without leaderboards | as before | n/a | n/a | yes | yes | still English only |
| Daily challenges (`DailyChallengesCard`) | emoji; "Bonus Reward Unlocked! +10 XP" (no such award exists); summed XP badge | drawn icons; dictionary words; count done; per-item worth kept; bonus panel and sum removed | n/a | n/a | n/a | yes | yes | |
| Monitor card | "Royal Monitor", crowns | "Class monitor", dictionary words, no emoji | n/a | n/a | n/a | yes | yes | |
| Edit profile dialog | English title | title from the dictionary | n/a | n/a | n/a | yes | yes | |

Reading order per band (phone, then 1280 px):

- early. Phone: Pip and his line, school mark + date, "Hello, {name}", the next thing (Open my homework, Listen), Make my video (when there is video homework), My stars, This week, our class, wallets, Edit my profile. 1280 px: the same single column, centred, 48 rem wide.
- young. Phone: school mark + date, "Hello, {name}", level ring + ribbon, Pip with the next thing (stacked under 420 px), Pip's line, Your week path, badge medallions (earned + 3 nearest), This week + best, podium, wallets, Edit my profile. 1280 px: the same column, centred, 48 rem wide; Pip beside the next thing.
- junior. Phone: Pip (small, silent) + school mark + date, greeting, status sentence; the next thing; Also open (up to 4); Daily challenges; My progress (ring, title, XP, distance); Your journey; Up next; This week + streak; class podium and neighbours; wallets; Edit my profile. 1280 px: greeting across the top; left 8/12: next thing, also open (2 columns), challenges, up next; right 4/12: my progress, journey, this week + streak; then the class and wallets full width.
- teen. Phone: school mark + date, greeting, status sentence; the next thing; Also open; the switch and My progress (or "the class table is below"); Your journey; Up next; This week + streak; class tables (when chosen); recent lessons; Edit my profile. 1280 px: greeting; left 8/12: next thing, also open, up next; right 4/12: switch, ring, journey, week; then class tables (2 columns, when chosen) and recent lessons full width.

## 2. Motion

`Page` entrance once; `Welcome` once a day (`student-home` scope, per account and device); `LivingRing` (`home-level-{studentId}`), `JourneyPath` (`home-journey-{studentId}`) and `CountTo` (`home-xp-{studentId}`) draw or count once from the last shown value; `pressClass` on the hero button and Listen. The JourneyPath's current node breathes only while it holds a `useLoopSlot` slot (Pip's breathing is the other). No `AchievementReveal` added anywhere; LevelGate / momentGate unchanged. The dashboard's own framer entrance was removed (the Page carries it).

## 3. Defect fixes

- `src/pages/StudentDashboard.tsx` (the `!studentProfile` branch): before, a failed or empty profile read showed "Loading your profile…" forever; after, loading shows a home-shaped skeleton and a failed or empty read shows `ErrorState` with Retry (`refetch` of the unchanged query).
- `src/pages/StudentDashboard.tsx` (`levelError` / `levelLoading`): before, a failed or empty points read drew Level 1, 0/100 XP; after, the progress column shows a skeleton while loading, `ErrorState` with retry on failure, and "Your level appears here after your first points." when the server has no row.
- `home/YoungHome.tsx`: the greeting now precedes the next thing (homework first after the greeting); the ribbon waits for the real level.
- `DailyChallengesCard.tsx`: removed the "+10 XP bonus" no server awards and the client-made XP total.
- `InactiveStudentLanding.tsx`: removed the guilt line, the "N students learning right now" claim (it counted all active students) and its query, and "Compete".
- `DemoDashboard.tsx`: removed the fabricated ranks, medals, challenges and timetable.

## 4. Strings added (`src/lib/copy/student.ts`, all `draft: true`)

status.openOne "One thing is open." / "Còn một việc cần làm."; status.openMany "{n} things are open." / "Còn {n} việc cần làm."; status.dueToday "The next is due today." / "Việc tiếp theo có hạn hôm nay."; status.dueTomorrow "The next is due tomorrow." / "Việc tiếp theo có hạn ngày mai."; status.dueOn "The next is due {date}." / "Việc tiếp theo có hạn {date}."; status.allDone "Everything is handed in." / "Mọi bài tập đã được nộp."; next.dueToday "Due today" / "Hạn hôm nay"; next.dueTomorrow "Due tomorrow" / "Hạn ngày mai"; next.moreOne "1 other thing is open" / "Còn 1 việc khác"; next.moreMany "{n} other things are open" / "Còn {n} việc khác"; work.title "Also open" / "Các việc khác"; work.all "All homework" / "Tất cả bài tập"; progress.ring "Level {level}: {current} of {next} XP" / "Cấp {level}: {current} trên {next} XP"; progress.loading "Counting your points" / "Đang tính điểm của con"; progress.error "We couldn't load your level." / "Không tải được cấp độ của con."; progress.none "Your level appears here after your first points." / "Cấp độ của con sẽ hiện ở đây sau khi con có điểm đầu tiên."; journey.title "Your journey" / "Hành trình của con"; journey.toGo "{n} XP to go" / "Còn {n} XP"; class.tableBelow "The class table is below." / "Bảng của lớp ở bên dưới."; profile.loading "Opening your page" / "Đang mở trang của con"; profile.error "We couldn't open your page." / "Không mở được trang của con."; profile.errorBody "Nothing was changed. Check the connection and try again." / "Không có gì bị thay đổi. Hãy kiểm tra kết nối và thử lại."; profile.pick "Choose a child at the top of the page to open their home." / "Chọn một bạn nhỏ ở đầu trang để mở trang của bạn ấy."; profile.card "Your profile card" / "Thẻ hồ sơ của con"; badges.earnedCount "{n} earned" / "Đã đạt {n}"; badges.earnedOf "{n} of {total} earned" / "Đã đạt {n} trên {total}"; badges.earned "Earned" / "Đã đạt"; badges.notYet "Not yet" / "Chưa đạt"; badges.featured "On your card" / "Trên thẻ của con"; badges.featureHelp "Tap an earned badge to show it on your profile card." / "Chạm vào một huy hiệu đã đạt để hiện nó trên thẻ hồ sơ của con."; monitor.title "Class monitor" / "Lớp trưởng"; monitor.body "You help your teacher lead the class." / "Con giúp thầy cô dẫn dắt lớp."; challenges.title "Daily challenges" / "Thử thách hằng ngày"; challenges.count "{n} of {total} done today" / "Hôm nay đã xong {n} trên {total}"; challenges.allDone "Today's challenges are done." / "Con đã xong các thử thách hôm nay."; challenges.done "Done" / "Xong"; challenge.checkin "Daily check-in" / "Điểm danh hằng ngày"; challenge.checkin.body "Open your homework page" / "Mở trang bài tập"; challenge.homework "Homework hero" / "Siêu sao bài tập"; challenge.homework.body "Finish your open homework" / "Làm xong bài tập đang mở"; challenge.class "Class champion" / "Nhà vô địch lớp học"; challenge.class.body "Come to a lesson" / "Đến một buổi học"; demo.eyebrow "Happy English Club"; demo.title "Welcome, {name}" / "Chào mừng {name}"; demo.body / demo.findTitle / demo.find.homework / .lessons / .points / .badges / .videos / demo.joinTitle / demo.joinBody (see the file); tour.page.title / .body, tour.find.title / .body, tour.join.title / .body, tour.next "Next" / "Tiếp", tour.back "Back" / "Quay lại", tour.start "Start" / "Bắt đầu", tour.skip "Skip the tour" / "Bỏ qua phần giới thiệu", tour.close "Close the tour" / "Đóng phần giới thiệu".

## 5. Needs the lead

- `src/components/student/homework/HomeworkCard.tsx` (S3's): on the home's "Also open" list an overdue card still shows the danger pill "Late" and a red "N days late" line (`IVORY_PILL.overdue`, `homeworkLook.overdue.pill`). The owner's ruling is never red, never "late" on the home. Suggested: a `calm` prop that maps `overdue` to the neutral pill with the word "Next" and drops the "late" date line; the home passes it.
- Shell gutters: `Layout`'s student `<main>` already has `container px-4` and top padding, so the home's Pages pass `HOME_PAGE_FIT` (`px-0 pt-0 …`, exported from `home/BandHome.tsx`). If the shell drops its gutters, delete that constant's use.
- `docs/VIETNAMESE_DRAFTS.md`: add the keys in section 4 to the owner's review list.
- Preview fixtures to see every state: profile read failing and returning null; points summary failing, loading, and null (no row); homework loading / failed / empty (finish line) / one item due today / one past due; teen with "Class table" chosen; a not-yet-enrolled child (DemoDashboard); a child with ended enrolments (InactiveStudentLanding).

## 6. Needs backend (not built)

- The teen briefing's approved teacher feedback, approved CEFR skills, weekly points trend; junior "one homework would do it" (homework XP values) and streak freeze. Unchanged from the earlier brief.
- Whether the daily challenges' "+1 / +20 / +15 XP" are really awarded: no server code was found for them. Shown as before (labels), but the owner should confirm or they should go.
- The achievements tab's figures come from a second `get_student_homeworks` call (`achievementData`); the inventory suggests counting from the shared homework query. Not changed: my prompt did not name that query.

## 7. Files deleted (each name grepped in `src/`, `scripts/`, `preview/`: no importer, only its own definition)

`src/components/student/nova/HeroCommandDeck.tsx`, `nova/NovaStatCard.tsx`, `nova/QuickActionDock.tsx`, `nova/SectionHeading.tsx`, `src/components/student/DailyStreakCard.tsx`, `WeeklyProgressCard.tsx`, `QuestCard.tsx`, `CelebrationOverlay.tsx`, `src/pages/StudentGames.tsx`, `src/components/quest/ActionCard.tsx`, `src/components/quest/StatTile.tsx`. Grep: `HeroCommandDeck|NovaStatCard|QuickActionDock|SectionHeading|DailyStreakCard|WeeklyProgressCard|QuestCard|CelebrationOverlay|StudentGames|ActionCard|StatTile` over `{src,scripts,preview}/**`: matches only inside the deleted files. `nova/ivory.ts` kept (live).

## Not touched (owned, no change needed this pass)

`home/GrownUps.tsx`, `home/MeLinks.tsx`, `home/StarJar.tsx`, `home/WeekPath.tsx`, `band/LookChoice.tsx`: already on tokens and in the dictionary; GrownUps' "one line per link" and Look in Me/Grown-ups (A5 STU-005/006) left for a later pass.

## Round 2 (R1-STUDENT-HOME corrections, branch `aurelia/stu-home-r2` from `560eee25`)

| # | Finding | What I did |
|---|---|---|
| 1 Blocker | Junior 1280: Daily challenges card ~1,000 px too tall over the class block | Cause: `h-full` on the card (`DailyChallengesCard.tsx`) inside the Split's main column, a stretched grid item, so it took the whole column's height starting halfway down. Removed. Re-read the composition: no other `h-full`, `h-screen` or absolute layer in the home files; the "Up next / challenges" row is `items-start` so neither stretches; ClassBlocks and wallets are outside the Split, full width. |
| Lead's eye | Junior main column a stack of full-width cards | Main: next thing, Also open (two-up from `sm`, as teen), then Up next and the challenges SIDE BY SIDE from `lg` (one column when only one exists); challenges are now a hairline section (`bare`), 36 px icons, tighter rows. Aside: ring, journey, week. Class podium and wallets full width below. |
| 2 | Paused (offline) read showed the finish line; paused points read said "no points yet" | `StudentDashboard`: `homeworkReady = data !== undefined/null && !isError`; `homework.loading` = not answered and not failed (covers pending AND paused). `NextThing`: error first, then `loading || !ready` is the skeleton; the finish line only after a successful answer. Points: new `HomeData.levelAnswered` (`data !== undefined && !isError`); `ProgressRing` says "Your level appears here after your first points." only then, otherwise the skeleton. No query changed. |
| 3 | Red "Missed" in My Classes / QuestLog "Missing" | Not mine (StudentScheduleCalendar, analytics: another package is fixing them now). |
| 4 | Overdue hero hid its due date | `NextThing` `DueBadge`: past = neutral badge "Due Thu 26 Nov" (`shortDate` from homeworkLook, as the cards), every band including early; today/tomorrow keep warn. Never red, never "late". `dueWords.ts` doc updated. WeekPath already prints a plain date. |
| 5 | Early phone: hero under the bar | Pip at 80 px BESIDE the greeting (one row for every band), his line portalled below the hero (as young), the speaker button at the end of the greeting row instead of its own row (`BandHome` no longer renders it; Early/Young pass it as `trailing`). Early heading h1 on phones. Estimated hero button bottom ~450 px at 375 x 812. Bottom padding: the shell's `<main>` already has `pb-[calc(9rem+safe-area)]` below `md` (Layout.tsx:207), so nothing is ever under the bar at the end of the page. Young: Pip goes under the card below 420 px (`flex-col-reverse`). |
| 6 | Teen: kid titles | `ProgressPanel`: `band` prop. Teen ring has no title line; caption "Level 5 · 180 XP to go"; journey steps "Level 3 / 4 / 5 / 6" with no captions. Junior, young, early keep `getLevelTitle`. levelUtils untouched. |
| 7 | Challenges promised XP no server awards; "Homework hero" done with no homework | Grep `src/` and `supabase/` (functions, migrations) for the awards: the ONLY award is the check-in, `src/hooks/useLoginChallenge.ts:126-136` (point_transactions insert, `points: 1`) and `:106-112` (`daily_login_rewards.xp_awarded: 1`). "+1 XP" kept for it alone; Homework hero and Class champion carry no XP figure (`xpReward` optional; the card prints it only when set). Homework hero is shown only when the read answered and there is open work or a hand-in today, and is "Done" only when a submission's `submitted_at` is today (Hanoi). Class champion appears only on a day with a lesson, shows its start time, and is never marked done (`tracked: false`: the page knows a lesson was held, not that this child came) and is not counted in "N of M done". Hook unchanged. |
| 8 | Failed/loading points showed Level 1 / 0 XP / 0 stars | Achievements tab: badges and the profile card wait for an answered read (skeleton), failure = ErrorState + Retry, answered with no row = "after your first points". Young badges and the early star jar: same. Inactive landing: ring and "kept for you" line only from the server's `hero`; skeleton while reading; failure with Retry. |
| 9 | Inactive landing: family name, tuition for all bands, English only, framer ignores Calm | `givenName`; the money tile goes to `?tab=grownups` for early/young/junior, `/tuition` for teens; every string through `Bi` (new `inactive.*` keys); entrance by `useMotionLevel` (full: rise, calm: fade, off: none). |
| 10 | Welcome per account, not per child | `scope={"student-home:" + studentId}`, still once a Hanoi day per login and device. |
| 11 | Page entrance replays on tab return and twice on first load | `useEnterOnce(key)` in `BandHome.tsx` (module memory per page load, decided once per mount); home and each tab (`TabPage`) play once per child and tab; skeleton Page has `enter={false}`. |
| 12 | StarJar replays | Drops once per child per page load (module Set, decided at mount); accessible name "420 stars". |
| 13 | Repeated "Supreme Scholar" above level 10 | Above level 10 the journey and ring use "Level N" (no repeated title, no caption). |
| 14 | Repeated figures | Journey no longer repeats "XP to go" (said once under the ring); the hero's "N other things are open" only for young (junior/teen show Also open right below); finish line hides "Next class" for junior/teen (Up next shows it). |
| 15 | Teen switch an incomplete tab pattern | Two buttons with `aria-pressed` in a labelled `role="group"`. |
| 16, 17 | Nav More sheet, group names | Not mine (StudentNavBar). |
| 18 | Unguarded localStorage; duplicated onFeatureBadge | One guarded `onFeatureBadge`; WelcomeTour guarded (blocked storage = tour not started, never a crash). Tour scrolls smoothly only at motion "full"; its words have Vietnamese beneath. |
| 19 | Greeting on two forced lines | One line "Good morning, Anh" (Vietnamese beneath when the band shows it). |
| Lead 10 | Up next rendered twice | Rendered once, in the main column, every width (junior and teen); no longer inside the "My progress" aside. |
| Minor | Young "Your week" beside "This week" | `path.title` now "Lessons and homework this week" / "Buổi học và bài tập tuần này". |

Not done, and why:
- Performance: the second `get_student_homeworks` call (`achievementData`) runs on every home load; removing it is a query change, which my prompt does not allow.
- Achievements tab: when the points read fails, the ErrorState stands where the h1 was (no h1 on that tab in that state).
- Badge names and rules have no Vietnamese (the catalogue in `AchievementBadges.tsx` is data; left for the copy pass).
- The progress ring and journey memory is per page load, not per day (unchanged; fx-owned).

Strings added (draft): `inactive.welcomeBack`, `inactive.kept`, `inactive.keptTeen`, `inactive.welcome`, `inactive.welcome.body`, `inactive.benefit.{xp,badges,lessons}` (+ `.body`), `inactive.tile.{homework,money,grownups,journal}` (+ `.body`), `inactive.choose`, `inactive.available`, `inactive.request`; changed `path.title`. English and Vietnamese in `src/lib/copy/student.ts`.

Needs the lead: preview fixtures for a paused homework read (offline), a paused points read, a points read returning null, an overdue next thing, a child with no homework (challenges without Homework hero), a lesson today (Class champion with its time), and the inactive landing for a teen and a junior.

## Round 3 (R2-STUDENT-HOME corrections, branch `aurelia/stu-home-r3` from `fd9535d5`)

| # | Lead's item / finding | What I did |
|---|---|---|
| 1 (R2 F1, F6) | Wallet printed "Points 0" for a loading or failed points read; its entrance replayed | `HomeData.classPoints` answers `null` until the points summary answered; `classPointsFailed` = its isError. `ClassWallets` and the teen class table pass both to `StudentWallet`: a figure-shaped skeleton while loading, "—" with "could not be loaded" on failure (the progress part carries the retry), the figure only when known. Withdraw stays off and "you can withdraw up to" is not printed until the points are known. `hec-page-enter` removed. Cash read, ledger and every wallet call unchanged. Wallet words in the dictionary with Vietnamese (`wallet.*`). |
| 2 (R2 F2) | Journey nodes numbered by position ("3" beside "Level 5") | `JourneyPath` (fx, additive): optional `marker?: string \| number` on a step, shown in a next / later node instead of `i + 1`; default unchanged; done keeps the tick, current its brass fill. Showcase: a marked level path in `preview/visual-ux/AureliaMotionPage.tsx`. Hierarchy: the ring carries the NUMBER (level inside, "120 / 300 XP" under it; no title, no distance); the journey carries the WAY: done step ticked (junior "Quiz Warrior / Level 3", teen "Level 3"), current step in the strong weight with "You are here", next step marked with its level number and the goal "N XP to go" in ink semibold (the one place the distance is printed), later step marked. The current level number: in the ring, and at most once more in the journey (teen). Screen-reader state words from the dictionary. |
| 3 (R2 F3) | Teens met child titles outside the home | One rule: `src/components/student/levelTitle.ts` (`levelTitleFor`, `levelNameFor`): teen none; early / young / junior `getLevelTitle` up to level 10; above 10 none. Used by ProgressPanel, LevelGate (the moment), ProfileShareCard, LevelProgressRing, InactiveStudentLanding, StudentAnalyticsModal (viewer's band; staff keep titles) and the young ribbon. Grep: `getLevelTitle` in `src/components/student` and `src/pages/Student*` now only inside the helper. `HomeData.levelTitle` removed. levelUtils untouched. |
| 4 (R2 F4, F10) | Badges read swallowed errors | `achievementData` queryFn throws the RPC's and the count's `error` (same two requests). New `home/BadgeShelf.tsx`: loading = medallion placeholders in the shelf's grid, failed = ErrorState + Retry (refetches whichever read failed), ready = `AchievementBadges`; "not earned" only after BOTH the points read and this read answered. Young home and Achievements tab; the heading (h1 on the tab) is drawn in every state. Wording matches the counts (counts unchanged): homework badges "Have N homework marked" / "Có N bài tập được chấm"; Perfect Week / Month "Come to 5 / 20 lessons"; class badges "Come to N lessons"; streaks "N days in a row"; Early Bird "Have your first homework marked" (counted exactly as First Steps); Level 5 / 10 "Earn 1,000 / 4,500 XP" (the thresholds in code). Every badge name and rule has Vietnamese (draft) beneath for the bands that read it. |
| 5 (R2 F12) | Second `get_student_homeworks` call | NOT changed: the shapes differ (below). |
| 6 (R2 minors) | | F5: the check-in title is a link to `/student/assignments` while not done. F7: due badge English + Vietnamese ("T6 27/11"), greeting date with Vietnamese beneath ("Thứ Sáu, 29 tháng 11") for early / young, badge catalogue, earned count, wallet. F8: the status sentence is withheld when the hero is the finish line (todo 0, no lesson today), so the teen says it once. F9: `class.stars` now "Our class has N stars this month"; useClassmates header corrected. F10: BadgeShelf. F11: the tour moves focus to its Next button on every step, Escape closes it, entrance / scrim / ring follow the motion level (full rises, Calm fades, Off instant). |
| Craft | | Skeletons shaped like what replaces them (ring: circle + line; wallet points: figure + caption; badges: medallions). Two-line due label in the md radius, not a stretched pill. Young week path in a compact centred column. Young / early keep their cards, Pip, the jar, big buttons and Vietnamese on purpose; headings are the same h2 serif in every band (CARD_TITLE = Section md). New tints only through tokens, so dark mode follows them. |

### Item 5: why the count was not derived from the page's homework query

- Today: `get_student_homeworks(p).submissions.filter(s => s.status === "graded").length` counts every submission of the child from EVERY class ever (the RPC's `submissions` is `WHERE hs.student_id = p_student_id`, no class filter; migration 20261122150000).
- Derived: `fetchStudentHomework` keeps only `homeworks` of CURRENT enrolments set for this child (`e.end_date IS NULL`, `homework_is_for`) with one submission per homework (Map, last wins) and drops the raw list. A child who changed class would count fewer and could lose a badge. So the second call stays. Options for the lead: `enabled` only for the young band or the Achievements tab (same request, fewer runs), or a shared fetch in `src/lib/studentHomework.ts` that also returns the raw submissions (not my file).

### Strings added / changed (round 3, `draft: true`)
`wallet.*` (title, note, loading, error, errorBody, points, pointsEarned, pointsFailed, cash, cashUnits, rate, canWithdraw, withdrawOpens, pendingOne, pendingMany, withdraw, deposit, history); `journey.here` "You are here" / "Con đang ở đây", `journey.stateDone/Next/Later`; `badges.loading`, `badges.error`, `badges.errorBody`; changed `class.stars`. Badge names and rules in Vietnamese live in the AchievementBadges catalogue.

### Needs the lead / the owner
- Owner: the badge NAMES "Perfect Week", "Perfect Month" and "Early Bird" promise more than the code counts. The rules now say what is counted; names or counts are the owner's call.
- Shell (not mine): the assistant button sits on Pip's line on the early first screen and should not be offered to the early band.
- HEC Docs templates (not mine): the printed profile card uses the `levelTitle` filter for every band, so a teen's PRINTED card still carries a child title.
- `docs/VIETNAMESE_DRAFTS.md`: add the keys above.
- Fixtures: points read loading / failing with an economy class, badges read failing, teen at level 4 and level 12, teen with no homework and no lesson today.

### Not done
- Ring / journey memory per page load (fx-owned). Fallback words "Homework" / "Class" in NextThing and the wallet dialogs are English only.

## Round 4 (R3-STUDENT-HOME corrections + design round, branch `aurelia/stu-home-r4` from `39ee74f1`)

Where I am / next step: written and committed, not run. Next: the lead type-checks (`tsc -p tsconfig.app.json`), runs the suites, renders every band at 375 and 1280 (teen dark), the streak read loading and failing, the class board failing, a teen at level 4 and 12 pressing Share.

### Truth items
| # | Item | Done | Proof |
|---|---|---|---|
| 1 | Check-in "+1 XP" never paid | done | `xpReward` removed from the check-in (StudentDashboard `dynamicChallenges`); DailyChallengesCard never prints XP for id "1" whatever it is passed; HowToEarnXP's "Daily Check-In +1 XP" row removed, the tip now says "keep your streak going"; `challenge.checkin.body` = "Open your homework page to keep your streak". Grep `\+1 XP|check-in` over the student files: comments only. The hook's own toast ("+1 XP earned!") is the hook owner's: Needs the lead. The insert is untouched. |
| 2 | Streak badges "not earned" on a failed or slow read | done | Hook diff below. Dashboard: `streakReady = !streakLoading && !streakFailed`; BadgeShelf on the Achievements tab and the young home: `ready` needs it, `failed` includes it, Retry refetches it; `HomeData.streakReady / streakFailed / streakRetrying / onRetryStreak`; WeekStrip (every band) draws seven circle placeholders while loading and ErrorState + Retry on failure, the best run and StreakLine only after a successful read; StreakLine returns null until ready; junior Pip gets the streak only when ready; the profile card's streak tile is a skeleton, or a dash with "The streak could not be loaded.", and Share waits for the figure. |
| 3 | Shared profile card printed a child title | done (by routing) | The template hard-codes the expression `data.level \| levelTitle` and its schema has `additionalProperties: false`, so the decided title cannot be passed as data. ProfileShareCard uses HEC Docs only when `levelTitleFor(level, band) !== null` (early / young / junior up to 10, where the filter prints exactly the rule's title); for a teen, or above level 10, the image is the html2canvas capture of the on-screen card, which follows the rule. |
| 4 | `get_student_homeworks` sent twice | done | Below. |

Hook diff (`src/hooks/useLoginChallenge.ts`, additive only): the three reads also destructure `error` and the returned data gains optional `readFailed`; the hook returns four extra fields `streakLoading` (`!!studentId && data === undefined && !isError`), `streakFailed` (`isError || data.readFailed`), `streakRetrying` (isFetching) and `refetchStreak`. No query, filter, key, staleTime, write, toast or existing field changed. Callers (Grep `useLoginChallenge`): `src/pages/StudentDashboard.tsx` (streakData + the new fields) and `src/pages/StudentAssignments.tsx` (only `recordHomeworkVisit`, unchanged).

Item 4, the two derivations side by side (one response `r` of `get_student_homeworks(p_student_id)`):
- List. Before: `fetchStudentHomework(supabase, id)`. After: the SAME function, handed a client whose `rpc` calls `supabase.rpc(fn, args)` as a method and keeps `r.data`. Same code, same answer, same list; it throws on error as before.
- Count. Before (inside `student-achievement-data`): `(r.submissions || []).filter(s => s.status === "graded").length`. After: the same expression over the kept `r.data.submissions`.
- Key `["student-assignments", id, "with-graded"]`, under the list's key, so every existing invalidation of `["student-assignments"]` or `["student-assignments", id]` refreshes it. The list is also written to `studentHomeworkKey(id)` with `setQueryData`, as this page's query used to fill it, so the homework page still opens from cache. `student-achievement-data` now holds only the attendance count (same request); `achievementData`, `achievementError` and its retry combine the two as before (answered when both answered, failed when either failed).

### Design round
| Item | Status | What |
|---|---|---|
| a teen/junior split | partly | "Also open" is a short list of rows (title; class and date as text; warn badge only for today / tomorrow; one quiet "Open"; the whole row a 56 px button with press feedback) instead of four boxed cards with four full-width buttons; the hero stays the one primary button. Teen "Class table" scrolls to the table (smooth only at "full") and moves focus there. Level said once in the ring, once in the journey's current step. |
| b journey | done | The goal "N XP to go" is the path's centre, in the display serif at h2 under "Next level". Teen next / later rows say "Next level" / "After that" beside the number node (R3 F7); younger bands keep the title beside the number. Kept vertical: at 4/12 of 1280 four titled steps across would crowd. |
| c young/early | partly | Young ribbon title with Vietnamese beneath (`levelTitleViFor`, drafts); week-path dates and week-strip day letters (T2..CN) bilingual; class blocks say "this month". Pip alone on a row on the narrowest young phone: not changed. |
| d phones | unchanged, already right | Homework first after the greeting in every band; the shell pads by `--hec-bottom-bar`. |
| e states | done | Hero skeleton shaped like the hero; homework and points failures carry a calm second sentence; week strip loading / failed; class board failure with Retry (R3 F11; no term and before-joined are not failures); finish card offers "See what you handed in" for junior / teen when there is handed-in work (R3 F12). |
| f dark | tokens only | Nothing outside tokens. |
| g motion | unchanged | Welcome once a day per child; ring / journey / CountTo per id; press feedback on the rows; the scroll respects the motion level. Ring / journey memory still per page load (fx). |

R3 minors: F1-F3, F5, F7, F8 (except the hook toast), F9, F11, F12, F13 (unused `motion` import gone; tour traps Tab and returns focus) done. F4 (wallet cash): the wallet files are another agent's now. F6 (Sunday week): hook owner. F10 (nav links): shell.

### Strings added (round 4, draft)
`week.loading`, `week.error`, `week.errorBody`, `next.errorBody`, `progress.errorBody`, `journey.nextLevel` "Next level" / "Cấp tiếp theo", `journey.after` "After that" / "Sau đó", `journey.goal`, `card.totalXp`, `card.level`, `card.streak`, `card.streakUnknown`, `card.share`, `card.saving`, `work.open` "Open" / "Mở", `finish.seeDone` "See what you handed in" / "Xem các bài con đã nộp", `class.monthYou`, `class.monthNear`, `class.monthPodium`, `class.error`; changed `challenge.checkin.body`. Level titles in Vietnamese in levelTitle.ts.

### Needs the owner
- The daily check-in's point FAILS EVERY DAY: `useLoginChallenge` inserts `point_transactions` with `type: "engagement"`, which `point_transactions_type_check` (migration 20261023090000) refuses, and the error is not read. Options: (a) the check-in earns no points: remove that insert and the toast's "+1 XP", keep the streak; (b) it earns a point: a migration allowing the type (or a server-side award), after which "+1 XP" may come back. Not changed here (a write).
- Badge names "Perfect Week", "Perfect Month", "Early Bird" (as round 3).

### Needs the lead
- `useLoginChallenge.ts`: its toast still says "+1 XP earned!"; the Sunday week (R3 F6: `startOf("isoWeek")`).
- hec-docs `profile-card`: print `data.title` when given (optional `title` in the schema); then ProfileShareCard can pass `levelTitleFor(...)` and use HEC Docs for every band.
- HowToEarnXP's "+50 Focus XP" (5-class streak) and "+5 XP bonus" are unverified figures, as the check-in was.
- Shell (R3 F10): nav items as links; the "Class" group without My Classes.
- `docs/VIETNAMESE_DRAFTS.md`: the keys above.

## Round 5 (HOMES-R5, corrective, branch `aurelia/homes-r5` from `d6a3f30e`; R4-STUDENT-HOME) - written, not run

| Finding | State | Where |
|---|---|---|
| S1 / Major 3: "On your card" put the badge on no card | **Done: the card draws it** (the first option: a small change). A 28 px brass-ringed medallion with the badge kind's icon and the badge's name (Vietnamese beneath for the bands that read it), under the "LV N" line, on screen and so in the captured image. The HEC Docs template has no badge field, so when a badge is chosen the image is the capture of the on-screen card (as for teens). Only an EARNED badge of THIS child is drawn: the choice is kept per device (`featured_badge_id`, unchanged key), so on a shared phone another child's choice is not drawn. | `AchievementBadges.tsx` (`isBadgeEarned`, the one rule now shared, `cardBadgeFor`), `ProfileShareCard.tsx` (`badge` prop), `StudentDashboard.tsx` (`cardBadge`) |
| Minor 4: check-in challenge drawn from the streak read while unread / failed | **Done.** The check-in is in the list only once the streak read answered; while it is out or after it failed it is left out, so "N of M done" counts only what is known (the week strip already says when the streak failed). | `StudentDashboard.tsx` `dynamicChallenges` |
| Minor 5: cache write inside the homework queryFn | **Done (made safe, not dropped).** The queryFn takes `signal`, records `startedAt`, and writes the list into the homework page's entry only when the read was not aborted AND that entry's `dataUpdatedAt` is older than `startedAt`. | `StudentDashboard.tsx` homework query |
| Minor 6: "7 things are open" beside five things | **Done.** With more than four other pieces, a last quiet row "N more in All homework" (a Link to `/student/assignments`), so hero + rows + "N more" = the count. | `HomeSections.tsx` `OtherWork` |
| Minor 7: ring, ticks, seal redraw on every visit | **Done.** New `DrawOncePerDay` (home folder): on a later visit the marks render inside `AnimatePresence initial={false}`, which starts framer-motion elements at their `animate` values. First arrival per Hanoi day, per signed-in person, per child (scope carries the student id), from the fx kit's own memory `useFirstArrival` (key `hec-arrived:<user>:draw:<scope>`, the fx kit's key pattern; no key of this package's own). Applied to the young ribbon's InkRing, WeekPath's done ticks, and the home's finish Seal / tick (the homework pages' FinishState is unchanged). Value changes after mount still move. | `DrawOncePerDay.tsx`, `YoungHome.tsx`, `WeekPath.tsx`, `FinishState.tsx` (`drawScope`, `userId`), `NextThing.tsx` |
| Minor 8: "keep your streak" | **Done.** `challenge.checkin.body` "Opening your homework page adds today's sticker"; the guide's tip is `earn.stickerTip` (bilingual via `Bi`). | `student.ts`, `HowToEarnXP.tsx` |
| Minor 9: a failed streak read hides all 18 badges | **Done.** The shelf is drawn once the points and badge reads answered and the streak read is over; with the streak failed, the three streak badges are a neutral "Could not check" medallion (not choosable, not counted), the count says "N earned" (not "N of 18"), and one line with Retry sits at the shelf's foot (Achievements tab; on the young home the week strip carries the Retry, so the shelf only names the reason). | `AchievementBadges.tsx` (`streakUnknown`, `streakRetry`), `BadgeShelf.tsx`, `StudentDashboard.tsx`, `YoungHome.tsx` |
| Minor 10: junior at level 9 "11 Level 11" | **Done.** Titled or plain decided per step. | `ProgressPanel.tsx` |
| Minor 11: wallet 0 offline | **Not done** (StudentWallet.tsx is another package's) | - |
| Minor 12: Pip alone on a row on the young phone | **Done.** Below 420 px: the next thing first, then ONE row of Pip at 64 px with his line beside him (matchMedia, no new key). From 420 px unchanged. | `YoungHome.tsx` |
| Minor 13: English toasts; uploaded photo in the capture | **Done.** Toasts from copy keys with Vietnamese as the description for the bands that read it; `useCORS: true` on html2canvas (if storage refuses CORS the photo is still left out and the initials show, as before). WeekPath's fallback titles and its sr-only "Done" / "Next" now bilingual. | `ProfileShareCard.tsx`, `WeekPath.tsx` |
| Minor 14: class block draws nothing while loading | **Done.** A compact SkeletonCard while the board is read. | `Classmates.tsx` |
| Minor 15: Achievements columns start at different heights | **Done.** The guide is in a `Section` frame like the card beside it (one hairline, card top on the heading row); the `lg:mt-8` offset is gone. | `StudentDashboard.tsx` |
| Minor 16 / "home nav items are links" | **Done in this package's files** (every home item that goes to a page is a `Link`: MeLinks, WeekPath lesson stops, "All homework", the new "N more" row, the check-in). The student nav bar's buttons are `StudentNavBar.tsx` (shell): needs the lead. | - |

### Reads changed (before -> after)
- `get_student_homeworks` (home): same rpc and arguments; the side write into `studentHomeworkKey(id)` is now conditional (not aborted, entry older than this read's start). No new request.
- None other. The badge on the card and the "could not check" badges use figures already read.

### Writes and auth calls
`git diff d6a3f30e -- src` read in full for this package's files: no insert, update, upsert, delete, rpc that writes, or edge-function call added or changed. localStorage: `featured_badge_id` read/written exactly as before; `DrawOncePerDay` uses the fx kit's `useFirstArrival` (its own `hec-arrived:*` keys, date only).

### Strings added (English / Vietnamese draft)
`earn.stickerTip`, `work.more`, `class.loading`, `badges.unknown`, `badges.streakUnknown`, `card.badge`, `card.shared`, `card.saved`, `card.failed`; changed `challenge.checkin.body`. All `draft: true`.

### Owner decisions
- Whether the profile card should carry a badge at all (built: it now does, small; the alternative is removing "tap to show it on your card").
- The image a child shares carries their full name and photo (unchanged, R4 (e)).

### Needs the lead
- The week strip uses `dayjs().startOf("isoWeek")` (device day, `useLoginChallenge.ts`, read-only to me); WeekPath was kept on exactly the same rule so the two "this week" blocks agree. Move BOTH to `dayjs().tz()` / `todayKey()` in one change.
- `StudentNavBar.tsx`: items as links with `aria-current`, bilingual `aria-label`, the Class group (R4 2.4).
- `StudentWallet.tsx` 0 while paused offline (R4 Minor 11).
- The fx kit has no "already drawn" prop; `DrawOncePerDay` relies on framer-motion's `AnimatePresence initial={false}` reaching nested motion elements. Confirm by eye (second visit of the day: the ribbon, ticks and seal appear drawn).
- Preview fixtures: (a) a featured earned badge (`featured_badge_id` = "xp_100") on the Achievements tab and its card, teen and young; (b) the streak read failing (shelf with three "Could not check", Retry at the foot; young home without its Retry); (c) the streak read loading (no check-in challenge on the junior home); (d) a junior / teen with 7 open pieces ("2 more in All homework"); (e) a junior at level 9; (f) the young home at 375 (Pip beside his line); (g) the class board loading; (h) Achievements at 1280 (columns on one hairline).
