# R3-STUDENT-HOME: independent review of STU-HOME round 3 and the student navigation (round 2)

Reviewed: the current head `f457b799` (contains `aurelia/stu-home-r3` at `886395b9` via merge `6890849a`, and `aurelia/navigation-r2`), the corrective diff `git diff fd9535d5 aurelia/stu-home-r3 -- src/` (27 files), the fifteen screenshots in `scratchpad/aurelia/review/w/`, R1 and R2 of this review, the package status (three rounds) and NAVIGATION_STATUS round 2. Motion is judged from code, not seen (reduced motion forced in every screenshot). No database or network service was queried: every statement about the database is read from `supabase/migrations/`.

## 1. Verdicts

- Student home, teen and junior: **76/100 - NEEDS REFINEMENT** (R1 70, R2 76)
- Student home, young and early: **77/100 - NEEDS REFINEMENT** (R1 67, R2 76)
- The learning journey and progress ring: **81/100 - NEEDS REFINEMENT** (R1 74, R2 77)
- Student navigation (grouped rail, phone bar, More sheet): **80/100 - NEEDS REFINEMENT** (R1 73)

Round 3 fixed what R2 asked: the wallet never prints 0 for an unread figure, the journey's markers are level numbers, one rule names levels on every screen, the badges' own read fails honestly. The two homes stay level because this review found two truth failures the earlier reviews accepted: the daily check-in's "+1 XP" is never added to the child's points (the database refuses the row), and the three streak badges still read a query that cannot fail. The journey and the navigation have no category under 4 but nothing at 5 either; none of the four reaches 95.

## 2. Scoring

### 2.1 Student home, teen and junior

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Teen 1280 light and dark balanced (main ends ~1280 px, aside ~1150, h-stu-teen-1280.png); junior composition holds (challenges beside Up next, class block full width, h-stu-junior-1280.png). In the failed and empty states the main column stops at ~540 / ~640 px beside an aside to ~1120 (h-stu-teen-hwfailed-1280.png, h-stu-teen-none-1280.png). |
| Information hierarchy and usability | 15 | 4 | 12 | Homework first after the greeting on both phones; status said once; the check-in is now the link to the homework page. The teen "Class table" still lands under the whole split with no scroll or focus move (TeenHome.tsx:109-130). |
| Animation and interaction (from code) | 15 | 4 | 12 | Wallet entrance gone (StudentWallet.tsx:81-85); entrance once per child and tab; Welcome per child per day. Ring, journey and count remember per page load only, so every app open redraws from 0 (fx). |
| Functional completeness | 15 | 3 | 9 | Wallet states are right (classPoints null until answered, StudentDashboard.tsx:480-482). But the junior home promises "+1 XP" for the check-in (StudentDashboard.tsx:302, DailyChallengesCard.tsx:141) and the only code that would pay it inserts `type: "engagement"`, which `point_transactions_type_check` does not allow (useLoginChallenge.ts:126-136; migration 20261023090000:73-77): the points never arrive (Finding 1). |
| Navigation and discoverability | 10 | 4 | 8 | "All homework", the check-in link, the switch; class table far from its switch. |
| Responsive behaviour | 8 | 4 | 6.4 | Clean at 375 and 1280 (h-stu-teen-375.png, h-stu-junior-375.png); 1024 not rendered. |
| Accessibility | 7 | 4 | 5.6 | Labelled `aria-pressed` switch, ring `role="img"`, journey `<ol>` with dictionary state words; wallet skeleton is a `role="status"`. |
| Performance | 5 | 3 | 3 | The badges' query still sends the SAME `get_student_homeworks` request the homework query sends (StudentDashboard.tsx:248 and studentHomework.ts:43) on every teen and junior home load, where nothing on the home reads it (Finding 5). |
| Design consistency | 5 | 4 | 4 | One title rule on every screen (Verified c). The teen's shared/downloaded profile card still prints the child title (Finding 3); teen journey prints "5 Level 5" (Finding 7). |
| **Total** | | | **76** | |

### 2.2 Student home, young and early

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Warm and tidy in the 48 rem column; week path now a compact centred column (h-stu-young-1280.png y 780-930); two-line due label reads as a label, not a stretched pill. On the young phone Pip stands alone in a ~150 px row between the card and his line (h-stu-young-375.png y 700-780). |
| Information hierarchy and usability | 15 | 4 | 12 | Early: "Open my homework" ends ~562 px, Listen ~624, bar from ~720 on an 812 px screen (h-stu-early-first-screen-375.png); young button at ~600 px. |
| Animation and interaction (from code) | 15 | 4 | 12 | StarJar once per child; wallet entrance removed; Welcome per child per day. |
| Functional completeness | 15 | 3 | 9 | The shelf waits for the points and badges reads, but three of its badges ("Getting Started", "Week Warrior", "Consistency King") read `longestStreak` from `useLoginChallenge`, whose queries never check an error and default to 0 while loading (useLoginChallenge.ts:36-74, 183-189): a failed or slow streak read shows them "not earned" and the earned count is wrong (Finding 2). The week strip shows next week on every Sunday (Finding 6). |
| Navigation and discoverability | 10 | 4 | 8 | Early four big doors; young Me and More. |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow at 375; the assistant is no longer offered to the early band (Verified h). |
| Accessibility | 7 | 4 | 5.6 | 72 px early targets, Listen on hero and video door, StarJar named, badge state in words. |
| Performance | 5 | 4 | 4 | The young home uses the badges' read; nothing new queried. |
| Design consistency | 5 | 4 | 4 | Vietnamese added to the due badge, date, badges, count, wallet. Left English only: the week-strip day letters, the week-path dates, the young ribbon's title (Finding 8); the young/junior podium does not say "this month" while the early line does (Finding 9). |
| **Total** | | | **77** | |

### 2.3 The learning journey and progress ring

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Ring, figures and line well made in light and dark (h-stu-teen-dark-1280.png). Teen next/later rows read "5  Level 5", "6  Level 6": the same number twice per row (Finding 7). |
| Information hierarchy and usability | 15 | 4 | 12 | Ring carries the number, journey the way; distance printed once ("180 XP to go"); current level printed twice for teen (ring and "Level 4"), once for junior. |
| Animation and interaction (from code) | 15 | 4 | 12 | Draw once per id, Calm draws, Off instant, breath only with a loop slot; per page load, not per day. |
| Functional completeness | 15 | 4 | 12 | Markers are levels (ProgressPanel.tsx:105, 119; JourneyPath.tsx:257); loading/failed/none states correct. |
| Navigation and discoverability | 10 | 4 | 8 | n/a beyond its place. |
| Responsive behaviour | 8 | 4 | 6.4 | Stacks cleanly at 375. |
| Accessibility | 7 | 4 | 5.6 | State words now passed from the dictionary (ProgressPanel.tsx:133-138); marker `aria-hidden`; ring label English for every band. |
| Performance | 5 | 5 | 5 | Pure: no query, memory in a module Map. |
| Design consistency | 5 | 4 | 4 | Leaf growing, brass only on the current node. |
| **Total** | | | **81** | |

### 2.4 Student navigation

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seven quiet slots at 1280; bilingual group names sit well in two lines for young (h-stu-young-1280.png header). |
| Information hierarchy and usability | 15 | 4 | 12 | Home and Homework first; money last; bars of at most five. |
| Animation and interaction (from code) | 15 | 4 | 12 | Smooth scroll only at "full" (StudentNavBar.tsx:104-106); the More sheet uses Radix Sheet's own slide, which follows only the OS setting, not Calm. |
| Functional completeness | 15 | 4 | 12 | Every destination placed (`studentRail` leftovers, navSections.ts:448-450); More = exactly `studentMore`. |
| Navigation and discoverability | 10 | 4 | 8 | My Classes under Me on both forms; but a group named "Class" holds only Class Reports and Class Gallery while "My Classes" is under Me (navSections.ts:392-393). |
| Responsive behaviour | 8 | 4 | 6.4 | Bar height published as `--hec-bottom-bar` (bottomBar.ts), Layout pads by it (Layout.tsx:226); early 72 px. |
| Accessibility | 7 | 4 | 5.6 | More is a modal Sheet with title, focus, Escape (StudentNavBar.tsx:199-246). Every destination is a `<button>` calling `navigate()`, not a link (Finding 10). |
| Performance | 5 | 4 | 4 | One extra query (picture sets), as before. |
| Design consistency | 5 | 4 | 4 | Group triggers and items both bilingual for the younger bands. |
| **Total** | | | **80** | |

## 3. Findings (most severe first)

1. **[Major] The daily check-in's "+1 XP" never reaches the child's points.** Evidence: the junior home prints "Daily check-in ... +1 XP" (h-stu-junior-1280.png y 1063-1090; StudentDashboard.tsx:302 `xpReward: 1`, DailyChallengesCard.tsx:141), the Achievements tab's guide says "Daily Check-In +1 XP" (h-stu-achievements-1280.png; HowToEarnXP.tsx:14, 115), and the hook's toast says "+1 XP earned!" (useLoginChallenge.ts:173). The only write that would add a point is `point_transactions.insert({ ..., type: "engagement" })` (useLoginChallenge.ts:126-136), whose error is not read; `point_transactions_type_check` allows only homework, participation, adjustment, correction, reading_theory, vocabulary_quiz, early_submission (migration 20261023090000_homework_grading_integrity.sql:73-77, and 20260512170746 before it). `daily_login_rewards.xp_awarded` feeds no points total (20261116096000:24-27 says so). R1 and R2 verified the award by reading the insert, not the constraint. Not checked against the live database (no queries allowed). Why: a child is told every day that XP arrives that never does: the truth rule R1 finding 7 was about. Fix, now and without a decision: remove the "+1 XP" figure from the check-in (`xpReward` unset in StudentDashboard.tsx), from HowToEarnXP.tsx:14 and :115, and say so to the hook's owner for the toast. The owner then decides whether a check-in earns a point; paying it is a backend change (a server-side award, or a new allowed type plus a policy), after which the figure can return. Files: `src/pages/StudentDashboard.tsx`, `src/components/student/HowToEarnXP.tsx`; `src/hooks/useLoginChallenge.ts` (owner of the hook).

2. **[Major] Three badges still say "not earned" for a streak read that failed or is still out.** Evidence: "Getting Started", "Week Warrior", "Consistency King" are decided by `longestStreak` (AchievementBadges.tsx:160-162), which comes from `useLoginChallenge` (StudentDashboard.tsx:546-547, YoungHome.tsx:93-94). That hook ignores the error of all three reads (useLoginChallenge.ts:36-60, only `data` is read) and returns 0 while loading (183-189); BadgeShelf gates only on the points and badges reads (StudentDashboard.tsx:539-540, YoungHome.tsx:83-84). The same zeros reach the profile card's "Streak" and the young "Best: N days". Why: R2 finding 4's rule ("not earned" only after a successful read) holds for 15 of 18 badges; on a 7-year-old's home a failed read still takes away a badge and changes "3 earned". Fix: the hook's queryFn throws when any of its three `error`s is set and the hook returns `isError` / `isFetching` / `refetch` (hook owner); the page passes `streakAnswered` / `streakError` into BadgeShelf's `ready` / `failed` and its retry, and the profile card's streak and WeekStrip's best wait for it. Files: `src/hooks/useLoginChallenge.ts` (another owner), `src/pages/StudentDashboard.tsx`, `src/components/student/home/YoungHome.tsx`.

3. **[Major] The teen's shared profile card still carries a child title.** Evidence: the Share button renders HEC Docs `profile-card` with `level` only (ProfileShareCard.tsx:38-45); the template prints the expression `data.level | levelTitle`, a port of getLevelTitle for every band and every level, "Supreme Scholar" above 10 (hec-docs/templates/profile-card/document.njk:25). The on-screen card follows the one rule (ProfileShareCard.tsx:88-90); the image a teen shares does not. Why: the shared image is the one a teen shows other people; the rule "teens see Level N everywhere" breaks exactly there. Fix: pass `title: levelTitleFor(level, band)` (null for teens and above 10) in the document data, and have the template print `data.title` when present instead of the filter; rebuild `engine.generated.js` from `hec-docs`. Files: `src/components/student/ProfileShareCard.tsx`, `hec-docs/templates/profile-card/` (hec-docs owner).

4. **[Minor] The cash figure prints 0 while its read is paused offline.** StudentWallet.tsx:57 `cashOnHand = cashQuery.data ?? 0` and line 96 tests `isLoading`, which is false for a paused query: the bank shows "Cash 0". Fix: skeleton when `cashQuery.data === undefined && !cashQuery.isError` (the pattern the homework read already uses).

5. **[Minor] The same homework RPC is sent twice on every home load.** `achievementData` (StudentDashboard.tsx:248) and `fetchStudentHomework` (studentHomework.ts:43) call `get_student_homeworks(p_student_id)` with the same argument. The builder is right that the badge count cannot be taken from the mapped list (it keeps only current-class homework; the RPC's `submissions` are every submission of the child, migration 20261122150000, function body), but wrong that this needs a second request: one response holds both. Fix now: `enabled: !!studentId && (band === "young" || activeTab === "achievements")`; later, `fetchStudentHomework` returns the raw submissions too and the badges count from the shared cache entry (studentHomework.ts owner).

6. **[Minor] On Sundays "This week" shows next week.** useLoginChallenge.ts:51 `dayjs().startOf("week").add(1, "day")`: dayjs weeks start on Sunday (no `weekStart` set anywhere in `src/`), so on a Sunday the seven dates are the coming Monday to Sunday and the strip is empty on every band's home. Fix: `dayjs().tz().startOf("isoWeek")` (isoWeek is already extended in src/lib/date.ts). Hook owner.

7. **[Minor] Teen journey prints each future level twice in one row.** h-stu-teen-1280.png y 860-945: node "5" beside "Level 5", node "6" beside "Level 6" (ProgressPanel.tsx:105-106, 119 pass `marker: n` and title "Level n"). Fix: for teen, title the next/later steps by what they mean ("Next level", "Then") or drop the marker for teen and keep the position-free empty node.

8. **[Minor] Last English-only lines in the bilingual bands.** WeekStrip day letters (WeekStrip.tsx:16, "M T W T F S S"), week-path dates (WeekPath.tsx `dayjs(stop.date).format("ddd D MMM")`, h-stu-young-1280.png "Fri 27 Nov"), the young ribbon title "Quiz Warrior" (YoungHome.tsx:42-45), the profile card's "Total XP / Level / Streak / Share Profile Card" (ProfileShareCard.tsx). Fix: Vietnamese day letters (T2..CN) beneath, `viShortDate` beneath the path date, Vietnamese level titles in a dictionary keyed by level.

9. **[Minor] Periods not said on the young and junior class blocks.** "You: 420 points" (young) and "Near you ... 420 points" (junior) are THIS MONTH's board (useClassmates.ts:27) with no period, while early now says "this month" and the ring counts all time. Fix: "this month" in `class.you` / `class.points` or the block's heading.

10. **[Minor] Navigation items are buttons, not links.** StudentNavBar.tsx:263-278, 352-363, 223-238: `<button onClick={navigate}>`; no href, so no open-in-new-tab, no link role for a screen reader; `aria-label="Student"` English only. Fix: `NavLink`/`Link` with `aria-current`, keeping the classes.

11. **[Minor] A failed class read looks like no class.** Classmates.tsx:57 returns null when `!ready`, also when `failed`. Fix: a compact ErrorState with Retry when `failed`.

12. **[Minor] Teen empty and failed states leave half the main column empty, and the empty card has no next step.** h-stu-teen-none-1280.png: "You're up to date." then Up next, with ~480 px of blank main beside the aside. Fix: the finish card offers "See what you handed in" (homework page, done list), and Up next stays directly under it.

13. **[Minor] Code left behind.** ProfileShareCard.tsx:2 imports `motion`, unused; WelcomeTour's dialog moves focus but has no focus trap and does not return focus on close.

## 4. Earlier findings: status

### R2

| R2 # | Finding | Status | Evidence |
|---|---|---|---|
| 1 Major | Class wallet printed 0 for a loading/failed points read | **Fixed (in code; not seen)** | `classPoints` null until `pointsAnswered` (StudentDashboard.tsx:480-482); StudentWallet skeleton / dash + "could not be loaded" / figure (StudentWallet.tsx:114-138); Withdraw off and "withdraw up to" withheld until known (153, 171, 194). No screenshot shows a wallet: the made-up classes have no economy mode, also in h-stu-teen-pointsfailed-1280.png. New small gap: paused cash read (Finding 4). |
| 2 Major | Journey step numbers contradicted levels | **Fixed** | `marker` (JourneyPath.tsx:39, 257), set to the level (ProgressPanel.tsx:105, 119); junior "5 Scholar Knight", "6 Brain Master" (h-stu-junior-1280.png). Teen duplication: Finding 7. |
| 3 Major | Teens met kid titles in the moment, profile card, inactive ring | **Fixed on screen; not in the shared image** | One rule `levelTitle.ts:16-25` used by LevelGate.tsx:45, ProfileShareCard.tsx:90, LevelProgressRing.tsx:42, InactiveStudentLanding.tsx:64, StudentAnalyticsModal.tsx:171; printed card: Finding 3. |
| 4 Major | Badges read swallowed errors | **Fixed for its own read; partly overall** | queryFn throws both errors (StudentDashboard.tsx:251, 261); BadgeShelf states (BadgeShelf.tsx:43-74); h-stu-achievements-failed-1280.png shows the reason with Retry and the h1. Streak badges: Finding 2. Rule wording now matches counts (AchievementBadges.tsx:59-84). |
| 5 Minor | Check-in not a link | **Fixed** | DailyChallengesCard.tsx:106-116; h-stu-junior-1280.png underlined "Daily check-in >". |
| 6 Minor | Wallet entrance replayed | **Fixed** | StudentWallet.tsx:81-85, no `hec-page-enter`. |
| 7 Minor | English-only lines in bilingual bands | **Mostly fixed** | Date (HomeGreeting.tsx:132-136), due badge (NextThing.tsx:51-72), badges and count, wallet all bilingual (h-stu-early-first-screen-375.png "Hạn nộp T6 27/11", "Chủ nhật, 29 tháng 11"). Left: Finding 8. |
| 8 Minor | Teen finish line said twice | **Fixed** | HomeGreeting.tsx:41-47; h-stu-teen-none-1280.png has no status sentence. |
| 9 Minor | Early class line mixed periods | **Fixed for early** | `class.stars` "this month" (student.ts:84), comment corrected (useClassmates.ts:5-7). Young/junior: Finding 9. |
| 10 Minor | Achievements tab lost its h1 on failure | **Fixed** | BadgeShelf draws the heading in every state (BadgeShelf.tsx:48); h-stu-achievements-failed-1280.png. |
| 11 Minor | Tour: no focus, no Escape, ignored Calm | **Fixed** (no trap, no focus return: Finding 13) | WelcomeTour.tsx focus effect, Escape listener, `tipEnter`/`fade`/`instant` by motion level. |
| 12 Minor | Second homework RPC | **Not fixed** | Finding 5; the reasoning is half right. |

### R1 still open after R2

| R1 # | Finding | Status | Evidence |
|---|---|---|---|
| 6 / f | Teen kid titles beyond the home | Fixed on screen; shared image open | Finding 3. |
| 7 | Challenges promised unpaid XP | **Not fixed: the remaining "+1 XP" is unpaid too** | Finding 1 (missed by R1 and R2). |
| 8 / c | Failed points read showed 0 | **Fixed** | Wallet included (above). |
| perf | Second RPC | Not fixed | Finding 5. |
| g | Tour dialog focus | Fixed | above. |
| 16 (nav) | More sheet: no role, Escape, focus; teen flat list of 13 | **Fixed** | Radix Sheet with SheetTitle (StudentNavBar.tsx:199-246); grouped by the rail's headings (`studentMoreGroups`, navSections.ts:419-431). Not rendered in any screenshot. |
| 17 (nav) | Group names English only; "My work" twice; My Classes in two places | **Fixed** | `NavBi` on group triggers (StudentNavBar.tsx:374), "Make" (navSections.ts:391), schedule under Me on both (393, 367). New: "Class" group without My Classes (2.4). |
| 2.4 anim (nav) | Smooth scroll ignored motion level | **Fixed** | StudentNavBar.tsx:104-106, 126, 139. |
| 2.4 a11y (nav) | Sheet before the bar in DOM, Tab left the page | **Fixed** | Radix portal + focus trap. |

## 5. Verified in code

**(a) No 0 points / Level 1 / 0 XP / 0 stars for a loading or failed figure: Yes for the points figures; No for the streak figures.**
- Wallet, every band and the teen class table: `classPoints` null until answered, `classPointsFailed` = isError (StudentDashboard.tsx:480-482; ClassWallets.tsx:35-36; TeenHome.tsx:120-121); StudentWallet shows skeleton, dash with "could not be loaded", or the figure (114-138). Not visible in any screenshot (no economy class in the made-up data). Cash: Finding 4.
- Achievements tab: BadgeShelf `ready = pointsAnswered && achievementAnswered` (539); profile card only with `levelReady`, else ErrorState / "after your first points" / skeleton (568-583). h-stu-achievements-failed-1280.png: two reasons with Retry, no zero, no locked shelf.
- Young badges: same gate (YoungHome.tsx:83-85); ribbon only with `levelReady` (34).
- Early star jar: ErrorState on `levelError`, skeleton until `levelAnswered`, jar after (EarlyHome.tsx:57-72).
- Inactive landing: ring and "kept" line only from `hero`; skeleton until answered; ErrorState on failure (InactiveStudentLanding.tsx:85-124).
- Teen home with the points read failed: ErrorState with Retry in place of the ring, journey withdrawn (h-stu-teen-pointsfailed-1280.png; ProgressPanel.tsx:31-41, TeenHome.tsx:95).
- Not gated: the streak figures (three badges, earned count, profile card "Streak", young "Best"): Finding 2.

**(b) Journey and ring: Yes.** Markers are level numbers (ProgressPanel.tsx:105, 119; JourneyPath.tsx:257); the done node keeps its tick with "Level N" beneath for titled bands (117). Current level: teen twice (ring "LEVEL 4", journey "Level 4"), junior once (ring; the journey says the title). Ring and text read the same `current` / `next` (ProgressPanel.tsx:56-76; `label` from the same two), so they cannot disagree. Level 1: current, next, later; no done step, no line (`journeyProgress` lineEnd 0). Top: the server has none (points_level uncapped, 20261117120000:91-114); above 10 every band reads "Level N" (levelTitle.ts:18), so level 11 shows "11 Level 11" (Finding 7's duplication). The screenshots' "Level 4" at 420 points is the made-up data's: the server puts 420 in level 3 (300-600).

**(c) One rule for the level's name: Yes on screen, No in the shared image.** Grep `getLevelTitle` in `src/`: only `levelTitle.ts:12, 19` and levelUtils. Teen "Level N" in: home ring/journey (ProgressPanel), the level-up moment (LevelGate.tsx:45-56, title omitted, `level.moment` line hidden for teen), the profile card on screen (ProfileShareCard.tsx:90, "LV N" only), the inactive landing ring and sentence (LevelProgressRing.tsx:42, ivory branch prints only "LV N"; InactiveStudentLanding.tsx:64, 102-108 `keptTeen`), the analytics pop-up (StudentAnalyticsModal.tsx:171, viewer band). The HEC Docs profile card uses its own filter: Finding 3.

**(d) Badges: partly.** "Not earned" only after the points and badges reads answered: yes; after the streak read: no (Finding 2). Words match counts: yes for every rule (AchievementBadges.tsx:59-84 against 142-167: "marked" = graded; "Come to 5 / 20 lessons" = `floor(Present/5) >= 1 / >= 4`; "Earn 1,000 / 4,500 XP" for Level 5 / 10 matches points_level's steps 1000 / 4500). Names that promise more than counted: "Perfect Week" (any 5 lessons ever), "Perfect Month" (any 20), "Early Bird" (counted exactly as First Steps): owner's call. Earned medallions do not say what earned them. Second read: the builder's reasoning is half right (Finding 5): the count needs the RPC's raw `submissions`, not the mapped list, but both queries send the identical request.

**(e) Daily challenges: No.** XP shown: only "+1 XP" on the check-in (StudentDashboard.tsx:302; DailyChallengesCard.tsx:85, 141). Code that awards it: `daily_login_rewards.xp_awarded: 1` (useLoginChallenge.ts:106-112), which feeds no points; `point_transactions` insert with `type: "engagement"` (126-136), refused by `point_transactions_type_check` (20261023090000:73-77). No code really adds it to the child's XP (Finding 1). "Done": check-in = `!canClaimReward && hasCheckedHomeworkToday` from the streak read (StudentDashboard.tsx:305), device day not Hanoi (hook :19); Homework hero = a submission dated today in Hanoi from the answered homework read (288-294, 316); Class champion never done, `tracked: false`, not counted (319-330; DailyChallengesCard.tsx:55-57, 84). Each "Done" is something the page knows.

**(f) No red / late / missed / missing about the child's own homework; Absent red with its word: Yes.** Grep of home/, homework/, StudentScheduleCalendar, analytics/, HomeworkDetailDialog, DailyChallengesCard, StudentWallet, AchievementBadges, StudentDashboard: no "late"/"missed"/"missing" text rendered and no danger tone on homework; the copy keys `hw.stat.late`, `hw.section.late`, `hw.section.old` exist (student.ts:132-139) but nothing uses them. QuestLogTab "Not handed in" neutral (52-53); Absent `text-hec-danger` with its word (QuestLogTab.tsx:169-170, PerformanceHeatmapTab.tsx:475-480). The hero's past date is neutral (h-stu-teen-1280.png "Due Fri 27 Nov"); "Due tomorrow" warn is not about lateness.

**(g) Welcome and replays: Yes.** Welcome `scope="student-home:"+studentId` once a Hanoi day per login and device, children never delayed (HomeGreeting.tsx:117-128). Wallet entrance removed (StudentWallet.tsx:81-85). Page entrance once per child and tab (`useEnterOnce`, BandHome; StudentDashboard.tsx:56-59); StarJar once per child; ring, journey, CountTo per id. BadgeShelf and ClassWallets add no animation. A refetch keeps components mounted. BirthdayGate's framer entrance can replay on a tab return (birthdays only).

**(h) Bottom bar and assistant: Yes.** The bar publishes its measured height (bottomBar.ts:17-32; StudentNavBar.tsx:108-109), Layout's main pads by it (Layout.tsx:226); on the early first screen the Listen button ends ~624 px, the bar starts ~720 (h-stu-early-first-screen-375.png). AssistantLauncher returns null for a student whose known band is early (AssistantLauncher.tsx:45); no bubble in either early screenshot; for other students it sits at `--hec-bottom-bar + 1rem` (95), clear of Pip's line on young (h-stu-young-375.png, bubble at the foot of the page).

## 6. Fresh review, per band

- **Teen.** Credible for a 14-year-old: one-line greeting, one sentence, a serious hero with a neutral date, compact cards, a number-only ring, "Level N" everywhere on screen, no mascot, no emoji. Phone: greeting, hero, Also open, Up next, then progress: homework first. Split balanced at 1280 in the normal state; in empty and failed states the main column is half empty (Finding 12). Dark holds (leaf ring brightens, brass node readable); the shell's Install still shows a light box in dark (shell). The class table opens far below its switch. The one thing that would embarrass it: the shared card calling them "Quiz Warrior" (Finding 3).
- **Junior.** Balanced: challenges as a hairline section beside Up next, podium and neighbours full width. Titles appropriate. Weak: the check-in's unpaid "+1 XP" (Finding 1), the podium's unlabelled period.
- **Young.** Inviting: big serif hero with Vietnamese under every label, the level ring and ribbon, a compact week path, medallions with Vietnamese names, stickers, podium. Weak: Pip alone on a row on the narrow phone, English-only ribbon title and dates, streak badges not gated.
- **Early.** Inviting for a 6-year-old with a parent: Pip beside "Hello, Anh / Xin chào, Anh", the date in Vietnamese, one big homework button with Listen on the first screen, video door, star jar, stickers, one class line "this month". Weak: English day letters, and the wallet (if a class has economy mode) brings points and cash figures into a band that otherwise has no numbers but stars (owner's decision that it stays).
- **Between bands.** Differences with a reason: titles (teen none), Pip, bilingual lines, hero size. Without a reason: the class block's period (early says "this month", young and junior do not); teen has no daily challenges while junior does (unchanged, acceptable as the briefing tone).

## 7. What cannot reach 4 without a decision or a change elsewhere, and the scores with it resolved

| Item | Category held at 3 | Needs | Cost |
|---|---|---|---|
| Check-in "+1 XP" unpaid (Finding 1) | Teen/junior functional completeness | Nothing to reach 4: remove the figure (front end). The owner's decision plus a backend award only to show it again. | 3 pts |
| Streak badges ungated (Finding 2) | Young/early functional completeness | The hook's owner exposes the read's error (not backend) | 3 pts |
| Duplicate RPC (Finding 5) | Teen/junior performance | Nothing: an `enabled` condition in StudentDashboard | 1 pt |

Blocking 5, not 4: badge names "Perfect Week", "Perfect Month", "Early Bird" (owner's naming decision); the shared profile card's title (hec-docs template, Finding 3); ring/journey memory per page load rather than per day (fx owner).

Scores with the three items resolved: teen and junior **80**, young and early **80**, journey and ring **81** (nothing blocked), navigation **80** (nothing blocked). None would pass: 95 needs most categories at 5, and no category here is exceptional yet.

## 8. Genuinely good: keep it

- Every figure on the home waits for its read: the wallet's three states, the jar, the ribbon, the card, the shelf; failures say so with Retry and never a zero.
- One level-name rule in one 25-line file, used everywhere on screen, with the viewer's band.
- Journey markers as level numbers, the distance said once, the ring carrying only the number.
- Bilingual due label, date and badge names; the early first screen with the homework button and Listen above the bar.
- The More sheet as a real modal with the rail's headings; the bar's measured height used by the shell and the assistant; no assistant for the early band.
- The badge rules rewritten to say exactly what is counted.

## 9. Could not judge

- Motion: from code only. 1024 and 1440: from the grid rules. Not rendered: any wallet (the made-up classes have no economy mode), the teen Class table, the level-up moment, the inactive landing, the tour, the More sheet, the desktop group menus, junior/young/early in dark.
- Whether production still refuses `type: "engagement"`: read from the migration tree, which AGENTS.md calls authoritative; no database was queried.
- The made-up data's "Level 4 at 420 points" and "5 days in a row" beside two stickers are fixture inconsistencies, not the page's.
- Contrast by eye; phone fold assumes 375 x 812.
