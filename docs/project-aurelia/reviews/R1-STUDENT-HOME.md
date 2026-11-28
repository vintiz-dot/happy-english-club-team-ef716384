# R1-STUDENT-HOME: independent review of STU-HOME (student home, four bands, navigation)

Reviewed: `aurelia/stu-home` as merged into the current head (`3469247a`), the ten screenshots in `scratchpad/aurelia/review/c1/`, the baselines in `docs/project-aurelia/screenshots/before/`. Motion is judged from code, not seen (the screenshots force reduced motion).

Note on the screenshots: the "Also open" cards in them show "Due soon" badges and, in the junior shot, emoji-like glyphs in the pills. Neither exists in the current `HomeworkCard.tsx` (STU-DOING, `1b1e8ad0`, rewrote it after these were rendered). Card findings below are made against the current code, not the picture.

## 1. Verdicts

- Student home, teen and junior (Split): **70/100 - NEEDS REFINEMENT**
- Student home, young and early: **67/100 - NEEDS REFINEMENT**
- The learning journey and progress ring: **74/100 - NEEDS REFINEMENT**
- Student navigation (grouped desktop rail, phone bar): **73/100 - NEEDS REFINEMENT**

None reaches the 95 a home needs, and each has at least one category under 4.

## 2. Scoring

### 2.1 Student home, teen and junior

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Teen at 1280 is calm and well balanced (student-teen-1280.png), but junior at 1280 is visibly broken: the Daily challenges card runs ~1,000 px past its content, paints over the class block and swallows "Edit my profile" (student-junior-1280.png, y 950-1985). |
| Information hierarchy and usability | 15 | 4 | 12 | Homework is first after the greeting on both phones (teen hero button at ~460 px); the counts repeat three times ("7 things are open", "6 other things are open", "Also open"), and the empty state repeats the next class right above "Up next". |
| Animation and interaction (from code) | 15 | 4 | 12 | Ring, journey and count remember per id and do not replay on re-render, tab switch or view switch; the Page entrance does replay on every tab return and plays twice on first load (skeleton Page, then home Page). |
| Functional completeness | 15 | 3 | 9 | Error, loading, finish line all designed, but an offline/paused homework read falls through to "Nothing left today" (NextThing.tsx:60), and the same page's My Classes tab still shows red "Missed". |
| Navigation and discoverability | 10 | 4 | 8 | "All homework" link from Also open; teen class table and wallet hidden behind the switch (unchanged from before). |
| Responsive behaviour | 8 | 4 | 6.4 | Phone forms are clean, no overflow; junior desktop breaks (above). |
| Accessibility | 7 | 3 | 4.2 | Teen switch uses `role="tab"` without tabpanels, `aria-controls` or arrow keys (TeenHome.tsx:38-55); on a phone "Up next" sits inside `<aside aria-label="My progress">`. |
| Performance | 5 | 3 | 3 | A second `get_student_homeworks` RPC (`achievementData`, StudentDashboard.tsx:224) runs on every home load in every band although only young and the Achievements tab use it. |
| Design consistency | 5 | 3 | 3 | Hero hides a past due date while Also open (HomeworkCard/dateLine) and the young WeekPath print it. |
| **Total** | | | **69.6** | |

### 2.2 Student home, young and early

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Centred column reads well; badges, podium, jar are tidy (student-young-1280.png, student-early-375.png). |
| Information hierarchy and usability | 15 | 3 | 9 | On the early phone the "Open my homework" button sits at ~785 px, under the bottom bar on an 812 px screen: mute button, Pip, his line, date and greeting come first (student-early-375.png). Young has "Your week" and "This week" as two different sections. |
| Animation and interaction (from code) | 15 | 3 | 9 | StarJar drops every star on every mount at motion "full" (StarJar.tsx:46): it replays on each tab return and each child switch. |
| Functional completeness | 15 | 3 | 9 | A failed or loading points read shows "0 stars" and an empty jar (EarlyHome.tsx:67 passes the fallback figures), and young badges show XP badges as not earned. |
| Navigation and discoverability | 10 | 4 | 8 | Early: four big buttons; young: Me + More. |
| Responsive behaviour | 8 | 3 | 4.8 | Young phone: hero button at ~710 px, at the bar's edge; Pip stacks above the card under 420 px and pushes it down. |
| Accessibility | 7 | 3 | 4.2 | Listen buttons, Vietnamese beneath, 72 px early targets; but the error panel is the only red on the page and the StarJar's accessible name is a bare number ("420"). |
| Performance | 5 | 4 | 4 | Nothing new queried. |
| Design consistency | 5 | 3 | 3 | WeekPath prints the overdue item's past date ("Fri 27 Nov") while the hero beside it hides it. |
| **Total** | | | **67** | |

### 2.3 The learning journey and progress ring

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Ring, serif title, tabular XP and the vertical journey are well made in light and dark (student-teen-dark-1280.png). |
| Information hierarchy and usability | 15 | 3 | 9 | "180 XP to Level 5" is printed twice, 300 px apart (ring caption and journey caption); the journey adds no figure the ring has not given; for a 14-year-old it puts four kid titles ("Quiz Warrior", "Brain Master") in a column. |
| Animation and interaction (from code) | 15 | 4 | 12 | Draw once per id per page load, Calm draws, Off is instant, breath only with a loop slot; but per page load, not per day, so every app open redraws from 0. |
| Functional completeness | 15 | 3 | 9 | At level 10 and above the journey repeats "Supreme Scholar" on three or four steps (getLevelTitle caps at 10, the server's levels are uncapped); a paused points read says "Your level appears here after your first points." |
| Navigation and discoverability | 10 | 4 | 8 | n/a beyond its place in the aside. |
| Responsive behaviour | 8 | 4 | 6.4 | Stacks cleanly at 375. |
| Accessibility | 7 | 4 | 5.6 | Ring is `role="img"` with "Level 4: 120 of 300 XP"; journey is an `<ol>` with `aria-current="step"` and state words. |
| Performance | 5 | 4 | 4 | No queries. |
| Design consistency | 5 | 4 | 4 | Leaf for growing, brass only for complete, as the contract says. |
| **Total** | | | **74** | |

### 2.4 Student navigation

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The 17-label rail that overflowed 1280 (baseline) is now seven quiet slots. |
| Information hierarchy and usability | 15 | 4 | 12 | Home and Homework first; money link last. |
| Animation and interaction (from code) | 15 | 3 | 9 | `scrollIntoView({behavior:"smooth"})` and `scroll-smooth` ignore the motion level (StudentNavBar.tsx:99, 112, 293). |
| Functional completeness | 15 | 4 | 12 | Every destination still reachable (`studentRail` places leftovers). |
| Navigation and discoverability | 10 | 3 | 6 | Group names are English only for every band (StudentNavBar.tsx:322); "My work" is both a group and an item inside it; My Classes is under "Class" on desktop but under "Me" on the phone; the teen More sheet is a flat list of 13. |
| Responsive behaviour | 8 | 4 | 6.4 | Bar at most five; early 72 px. |
| Accessibility | 7 | 3 | 4.2 | The phone More sheet has no dialog/menu role, no Escape, no focus move, and sits before the bar in the DOM, so Tab from "More" leaves the page (StudentNavBar.tsx:165-202). |
| Performance | 5 | 4 | 4 | One extra query (picture sets), as before. |
| Design consistency | 5 | 3 | 3 | Menu items carry Vietnamese beneath, their group triggers do not. |
| **Total** | | | **72.6** | |

## 3. Findings (most severe first)

1. **[Blocker] Junior home at 1280: the Daily challenges card overflows by about 1,000 px and covers the class block and "Edit my profile".** Evidence: student-junior-1280.png y 950-1985 (empty white card body from 1180 to 1340, the class podium's "Near you" list cut in half with its points column showing in the right column, "Edit my profile" inside a white card); `src/components/student/DailyChallengesCard.tsx:52` keeps `h-full` on the card; inside `Split`'s main column (a stretched grid item, so `h-full` resolves to the whole column) the card takes 100 % of the column's height starting halfway down it. Why: the junior home's lower half is unreadable on every laptop; the class block a junior child looks for is overpainted. Fix: drop `h-full` from the section in `DailyChallengesCard.tsx` (it was for an old grid cell); re-render junior at 1280 and 1024 and check that ClassBlocks and the wallets start below the split.

2. **[Major] A paused (offline) homework read shows the finish line "Nothing left today" / "You're up to date."** Evidence: `src/components/student/home/NextThing.tsx:60` tests only `hw.loading`; `StudentDashboard.tsx:166-180` passes react-query v5's `isLoading`, which is `isPending && isFetching` and is false while the query is paused offline (default `networkMode: "online"`). With no data and no error the component falls to `FinishState` (line 145). The greeting stays silent (it checks `ready`), so the page claims everything is done with no other sign. Why: a child on a flaky phone connection is told they have nothing to do; the brief's rule is never success without the server. Fix: in `NextThing.tsx` gate on readiness: `if (!hw.ready && !hw.error) return <SkeletonCard .../>` (and pass `isPending` rather than `isLoading` as `loading` from `StudentDashboard.tsx`). Same pattern in `ProgressPanel.tsx:38-41`: show the skeleton when `pointsSummary === undefined` and keep "Your level appears here..." for a read that returned `null`; today a paused points read says the child has no points yet.

3. **[Major] Red "Missed" and emoji are still shown to children on the same page: the My Classes tab.** Evidence: `src/components/student/StudentScheduleCalendar.tsx:395-397`: homework with no submission gets `bg-hec-danger-tint text-hec-danger` with "❌ Missed" for a past day and, also red, "📝 Do it!" for a future one; lines 389-392 add "⏳ Pending", "📤 Sent!", "✅". This tab is `?tab=schedule` of `StudentDashboard`, framed by this package (StudentDashboard.tsx:532-547) and linked from "Me" for the three younger bands. Also reachable: the teen Class table opens `StudentAnalyticsModal` > `QuestLogTab` with a red "Missing" badge (`analytics/QuestLogTab.tsx:48, 72-76`). Why: the owner's ruling is never red and never "late/missed" to a child; the home is clean but one tap away it is not. Fix: in `StudentScheduleCalendar.tsx` use `calmState` / `dateLine` from `homework/homeworkLook.ts` and `StatusBadge` (neutral "To do", warn only for today/tomorrow, no emoji); in `QuestLogTab.tsx`, when the viewer is a student, map `missing` to the neutral tone with the word "To do". Hand both to their owners (STU-DOING / analytics) if not this package's files.

4. **[Major] The hero drops the due date of overdue work, inconsistently with the rest of the page (question c).** Evidence: `NextThing.tsx:47` (`DueBadge` returns null for `past`, all bands; early never shows a badge) and `HomeGreeting.tsx:43-51` (no due words); baseline student-home-teen-1280.png printed "Due Thu 26 Nov"; current student-teen-1280.png shows only the class name. Meanwhile `homework/homeworkLook.ts:63-77` (`dateLine`, the house rule since STU-DOING) prints a past date as plain "Due Thu 26 Nov" in the Also open cards, and the young `WeekPath.tsx:71` prints "Fri 27 Nov" (student-young-1280.png "Your week"). Why: the teen loses a fact they need to plan (how old is this?), and the same item shows a date in one place and none in another. Fix: in `NextThing.tsx` `DueBadge`, for `past` render the neutral badge with `next.due` ("Due Thu 26 Nov"), never warn, never danger, never "late"; keep it hidden for early (no badge at all there, as now). Leave the status sentence as "N things are open." (no "was due" wording). This keeps the ruling: neutral, no red, no "late".

5. **[Major] Early phone: the one primary action is below the fold, under the bottom bar.** Evidence: student-early-375.png: the mute button row, Pip (144 px), his speech line, the date row and "Hello, Anh" occupy the first ~580 px; "Open my homework" sits at ~785 px of an 812 px screen whose bottom ~90 px are the 72 px bar plus safe area. Young (student-young-375.png) lands at ~710 px, on the bar's edge. Why: brief G2 asks that the youngest child (often on a parent's phone) sees the next thing first; they now have to scroll to find the button. Fix in `EarlyHome.tsx`/`HomeGreeting.tsx`: put Pip beside the greeting (row, 96 px) instead of above it, move Pip's line below the hero (as the young band already does with `messageSlot`), and drop the separate SoundToggle row into the greeting row (`BandHome.tsx:47`). Target: hero button above 620 px at 375 x 812.

6. **[Major] Teen credibility: the journey prints four kid titles in a column.** Evidence: student-teen-1280.png aside: "Knowledge Seeker, Quiz Warrior, Scholar Knight, Brain Master" (ProgressPanel.tsx:81-91 uses `getLevelTitle` for every step), plus the ring's "Quiz Warrior" in the serif. Brief G5: the teen home is the adult product. Why: a 14-year-old reads this as a children's game, on the screen that is meant to treat them as one. Fix: for `band === "teen"` title the steps "Level 3", "Level 4"... and put the XP figure in the caption ("at 1,000 XP" from the server's `from`/`next`, which needs `level.from` / `level.next` passed through `HomeData`; or, without new fields, only "Level N"); keep titles for junior.

7. **[Major] Daily challenges still promise XP that no server code awards.** Evidence: `DailyChallengesCard.tsx` renders "+20 XP" (Homework hero) and "+15 XP" (Class champion) from `StudentDashboard.tsx:261-292`; the builder's own status (section 6) found no server code for them. "Homework hero" is also marked Done for a child who simply has no homework (line 256). Why: a junior child is told a reward exists that never arrives: the brief's truth rule, and the builder removed the "+10 bonus" for exactly this reason. Fix: remove the `+N XP` labels for ids 2 and 3 until the owner confirms an award (keep the check-in's +1 if `useLoginChallenge` proves it is paid), and require `homework.all.length > 0` for "Homework hero" to count as done.

8. **[Major] Failed or loading points read still shows a wrong level or 0 in three places.** Evidence: `StudentDashboard.tsx:252` fallback `{level:1, currentXp:0...}` reaches the Achievements tab's `ProfileShareCard` (line 492: "Level 1", "0 XP"), the young `AchievementBadges` (YoungHome.tsx:64-74, XP badges shown as not earned), and the early StarJar (EarlyHome.tsx:67: "0 stars", empty jar). `InactiveStudentLanding.tsx:41` does the same ("Your Rookie Explorer title and 0 XP are kept for you"). Why: a failed read looks like 0, which the review brief names as a truth failure. Fix: pass `levelReady`/`levelError` to these and render a skeleton while loading and nothing (or the ErrorState with retry) on failure, as `ProgressRing` does.

9. **[Major] InactiveStudentLanding greets a Vietnamese child by the family name and links tuition for every band.** Evidence: `InactiveStudentLanding.tsx:71` and `:83` use `full_name.split(" ")[0]` ("Welcome back, Nguyễn."); `givenName` exists for this. `:125` links "Financial History" to `/tuition` for all bands, against "money behind Grown-ups" for the three younger bands. It is also English only, and its framer entrance ignores Calm. Fix: `givenName(student.full_name)`; for non-teen bands point that tile to `?tab=grownups`; words through `Bi`.

10. **[Minor] Welcome is once per day per ACCOUNT and device, not per child (question d).** Evidence: `HomeGreeting.tsx:94` passes `data.userId` = the auth user (`StudentDashboard.tsx:393`); `Arrive.tsx:24` keys on it. On a family's shared login the second child never gets a Welcome that day; on a second device it plays again. Fix if the owner wants per child: key the record on `${userId}:${studentId}` (pass `scope={"student-home:" + studentId}`).

11. **[Minor] Page entrance replays on every tab return and plays twice on first load.** Evidence: `Page.tsx` adds `hec-page-enter` on mount; each `TabsContent` (StudentDashboard.tsx:455-547) unmounts when hidden, and the `ProfileSkeleton` Page (line 43) is replaced by the home's Page, so the fade/rise runs for the skeleton and again for the home. Fix: `enter={false}` on the home Page when it follows the skeleton (track "skeleton was shown" in a ref), and `forceMount` + `hidden` on the TabsContent, or `enter={false}` on tab Pages after the first.

12. **[Minor] StarJar replays its star drop on every mount (question d/e).** Evidence: `StarJar.tsx:46` `initial={full ? {y:-60, opacity:0} : false}` with no memory. Fix: remember per student id for the page load (as LivingRing does) or play only on the day's first arrival (`useFirstArrival("student-stars", userId)`).

13. **[Minor] Journey at the top of the title ladder repeats one title.** Evidence: `levelUtils.ts` caps `getLevelTitle` at 10; `points_level` (migration 20261117120000) is uncapped. At level 10 the journey reads "Wisdom Wizard / Supreme Scholar / Supreme Scholar / Supreme Scholar". At level 1 it shows three steps (current, next, later) with no line drawn, which is fine. Fix: in `ProgressPanel.tsx` LevelJourney, from level 10 use "Level N" as the title (or caption only), never a repeated title.

14. **[Minor] Repeated figures.** "180 XP to Level 5" (ProgressPanel.tsx:68) and "Level 5 · 180 XP to go" (line 88), 300 px apart; "7 things are open" / "6 other things are open" / Also open; on the finish line "Next class: Mon 30 Nov 17:00" right above Up next with the same lesson (student-teen-empty-1280.png). Fix: drop the journey's "XP to go" caption; in the hero, drop "N other things are open" when Also open is rendered below it (junior, teen), or make it the link; hide `finish.nextClass` when UpNext shows the same session.

15. **[Minor] Teen view switch is an incomplete tab pattern.** Evidence: `TeenHome.tsx:38-55`: `role="tablist"/"tab"`, no `tabpanel`, no `aria-controls`, no arrow keys, and the tablist's label equals one tab's name. Fix: make it a two-button segmented control with `aria-pressed` (simplest), or complete the pattern.

16. **[Minor] Phone More sheet accessibility and grouping.** Evidence: `StudentNavBar.tsx:165-202`: plain divs, no Escape, focus not moved into the sheet, the sheet precedes the bar in the DOM. Teen More lists 13 items flat while desktop groups them. Fix: render it as a `Sheet`/`DropdownMenu` (Radix gives focus, Escape, role), with the same group headings as the rail (`STUDENT_RAIL`).

17. **[Minor] Desktop group names in English only; one name used twice.** Evidence: `StudentNavBar.tsx:322` `navCopy[slot.copy].en`; groups "Learn / My work / Class / Me" carry no Vietnamese for the younger bands though their items do; "My work" group contains the item "My Work" (both "Bài của con"); My Classes is under "Class" on desktop and under "Me" on the phone. Fix: `Bi`-style label with the band's Vietnamese; rename the group "Make" / "Làm" (or the item "My pieces"); put `schedule` in the same group on both forms.

18. **[Minor] `localStorage` unguarded.** `StudentDashboard.tsx:425-426`, `WelcomeTour.tsx:55, 134` throw in a blocked-storage browser (the tour's throw is inside an effect and takes the demo page down). Wrap in try/catch as `featuredBadgeId`'s initialiser already does. The duplicated `onFeatureBadge` (StudentDashboard.tsx:422-427 and 434-438) can be one function.

19. **[Minor] Greeting typography at 1280.** "Good morning" and "Anh" are forced onto two block lines (Welcome.tsx:105, `block`) with no comma, leaving 900 px empty beside a three-row header (student-teen-1280.png). Fix: render the lines inline at `lg` (`lg:inline`) and add the comma in `greet.*` + name ("Good morning, Anh").

## 4. Verified in code (questions a-h)

**a. Truth of every figure. Yes, with two caveats.**
- Ring fraction = `currentXp / nextLevelXp` = `(all_time - from) / (next - from)` from `student_points_summary` (`useClassBoard.ts:164-175`); "120 / 300 XP" are those two numbers rounded (ProgressPanel.tsx:43-44, 63-65); "180 XP to Level 5" = `nextLevelXp - currentXp` = the server's `to_next`, the same subtraction the old junior home made. The ring's `label` and the text use the same `current`/`next`, so they cannot disagree. The only change from before: the old teen bar used the server's floored `progress` %, the ring uses the exact fraction (differs by under 1 %). Young's InkRing still uses `progress`.
- Journey: previous / current / next / next+1 levels, titled by `getLevelTitle`, numbered, "N XP to go" = the same `toNext`. Nothing invented. Level 1: three steps (no done step), no line drawn. Top: there is no top level on the server (uncapped from 5,500 points, +1 per 1,000); titles repeat from level 10 (finding 13).
- "7 things are open" = `todoCount` = late + next, the same count the baseline printed as "7 things to do"; "6 other things are open" = todo - 1 = pending minus the hero item (`nextAction` takes `late[0] ?? next[0]`, which is in `pending`). Consistent.
- Streak line: server `current_streak` / `longest_streak` from `useLoginChallenge`; "N days in a row · Best: M days", or "Welcome back. Your best is M days." when current is 0 and best > 0. No new arithmetic.
- Caveats: the challenges' "+20 / +15 XP" are not backed by the server (finding 7); fallback level 1 / 0 XP still reaches four places (finding 8).

**b. Owner's rulings.**
- Overdue never red, never "late": the home itself, yes (hero, status line, and the current `HomeworkCard` in Also open: neutral "To do" plus a plain date). No: My Classes tab, same page, red "❌ Missed" (StudentScheduleCalendar.tsx:395-397); teen Class table > analytics modal, red "Missing" (QuestLogTab.tsx:48). The homework load error is a red panel (ErrorState) on the home, which is a system error, not a judgement; acceptable.
- Broken streak welcomed back: yes (HomeSections.tsx:65-71), never "lost".
- No shaming comparison: junior shows podium plus the neighbours, last place only the one above with own gain (Classmates.tsx), teen full table only behind the switch. Yes.
- Teens: Pip only if chosen (MascotCompanion.tsx:108 `showPip`), no emoji in the teen home, finish line is the Seal, no confetti. Yes. (Kid titles: finding 6.)
- Tuition behind Grown-ups for younger bands: nav yes (StudentNavBar.tsx:137); InactiveStudentLanding no (finding 9).
- Class wallet stays on the home: junior, young, early yes (ClassWallets after the class block); teen only under "Class table" (TeenHome.tsx:108-127), which is how it was before this package.

**c. Hero due date when past due:** hidden in teen, junior and young (DueBadge returns null), never shown in early (no badge for early at all). Should be a neutral "Due Thu 26 Nov" badge, matching `dateLine` (finding 4).

**d. Replays.** Ring (`home-level-{id}`), journey (`home-journey-{id}`), XP count (`home-xp-{id}`): remembered in module Maps for the page load; a re-render keeps `from` (useState initialiser), a tab switch or the teen My progress/Class table switch remounts and finds the memory (no replay), a refetch with the same value does nothing and with a new value moves from the old one. A child switch has a new id, so it draws once for the new child (correct). A full reload or reopening the app redraws from 0 (memory is per page load, not per day). Welcome: once per Hanoi day per auth account and device, not per child (finding 10); it never delays or blocks children and sets no `pointer-events`. The page: no element blocks input; but the Page entrance (`hec-page-enter`, opacity from 0 over 320 ms) replays on every tab return and twice on first load (finding 11), and StarJar replays (finding 12).

**e. Motion levels.** OS reduced motion forces "off" (motion.ts:79). Ring: full and calm draw over `motionDur.data`; off instant. Journey: full draws and breathes (only with a loop slot, max two per page; Pip is the other); calm draws, no breath; off instant. CountTo: counts in full and calm only when a remembered value differs; off plain. Welcome: full = mark scale + lines rise in order within 600 ms; calm = fade together; off none. Page entrance: off under "off" (CSS). Exceptions: StarJar drops at full only (good) but replays; nav smooth scrolling ignores the level (StudentNavBar.tsx:99, 112, 293); WelcomeTour `scrollIntoView` smooth (WelcomeTour.tsx:114) and InactiveStudentLanding's framer entrance respect only the OS setting (Layout's `MotionConfig reducedMotion="user"`), not Calm/Off chosen in the menu.

**f. Failed and loading states.** A failed homework read: ErrorState with Retry, status line silent, Pip says nothing about homework, Also open hidden: never "All done". But a paused (offline) read shows the finish line (finding 2). A failed profile read: ErrorState with Retry, no endless loader (the `.single()` error returns null data, which also lands on the ErrorState). A failed points read: junior/teen show ErrorState with retry, no wrong level there; a paused one says "Your level appears here after your first points."; Achievements tab, young badges, early jar and the inactive landing still show level 1 / 0 (finding 8). Achievements query has no error branch (builder noted it).

**g. Demo screen and tour.** DemoDashboard: no number, rank, medal, timetable or challenge left; one real action (ClassCatalog). Tour: no competition words, no emoji. Left: the tour is English only (`en()`, no Vietnamese beneath while the page under it shows it), its `localStorage` is unguarded, its tooltip is `role="dialog"` without focus management. For a signed-up user with no student record the page passes `studentId=""` to ClassCatalog (StudentDashboard.tsx:300-302), whose join insert then cannot succeed (pre-existing). InactiveStudentLanding: guilt and fake-activity lines gone; family-name greeting and tuition link remain (finding 9).

**h. "Up next" rendered twice.** `UpNext` is pure (reads `data.sessions`, no query): no doubled query. The hidden copy is `display:none` (`hidden` / `lg:hidden`), which removes it from the accessibility tree, so a screen reader hears it once. Side effect: on a phone it is announced inside the "My progress" aside landmark (TeenHome.tsx:98, JuniorHome.tsx:62).

**Deleted files.** Grep of `src/`, `scripts/`, `preview/` for HeroCommandDeck, NovaStatCard, QuickActionDock, nova/SectionHeading, DailyStreakCard, WeeklyProgressCard, QuestCard, CelebrationOverlay, StudentGames, quest/ActionCard, quest/StatTile (and the bare words SectionHeading, ActionCard, StatTile): no match. Confirmed dead.

## 5. Visual review per band

- **Teen (1280, 375, dark):** the best of the four. Credible, quiet, the Split is balanced at 1280 (main to ~1360 px, aside to ~1290 px). Phone order is right: greeting, hero at ~460 px, Also open, progress. Dark mode holds: the leaf ring brightens, brass node and links keep contrast, nothing vanishes (the header's "Install" shows a light box in dark, outside this package). Weak points: three-row greeting, repeated counts, kid titles in the journey.
- **Junior (1280, 375):** phone is good and homework is first. At 1280 it is broken (finding 1); once fixed it will still be much longer than teen because challenges, class and wallets stack under a short aside; consider moving the class block into the aside under This week at `lg`.
- **Young (1280, 375):** inside the 48 rem column it is warm and age-right (Pip beside the card, big serif title, Vietnamese under every label). "Your week" and "This week" side by side confuse; badge names and "3 earned" have no Vietnamese; hero button sits at the bar's edge on a phone.
- **Early (375):** friendly, big targets, Listen everywhere, no numbers but stars. The hero is pushed under the fold (finding 5).
- **Navigation:** the grouped rail fixes the 1280 overflow of the baseline. "Learn / My work / Class / Me" are clear words for a reader of English; for the younger bands they need the Vietnamese. Hidden in More: for young and junior, Lessons, Class Reports, Journal, Resources, Vocabulary, My Work, Class Gallery, My Videos, Defend My Level, Picture Reader (when on) and Grown-ups; for teen, 13 items flat including Tuition, Achievements, My Classes and Reports.

## 6. Genuinely good: keep it

- The figures are the server's, end to end, and the ring cannot disagree with its text.
- Remembered motion (ring, journey, count) keyed per student: no replay on re-render, tab or view switch.
- Welcome never delays or blocks the page; the status sentence is silent when it cannot be true.
- The ErrorState with Retry for the profile, homework and points reads (the endless "Loading your profile..." is gone).
- DemoDashboard, the tour and InactiveStudentLanding lost every fake rank, medal and guilt line.
- The teen home's composition at 1280 and its dark form.
- Dead code really removed (eleven files, no importer left).

## 7. Could not judge

- Motion: judged from code only (reduced motion forced in every screenshot).
- Real data: the screenshots' "Also open" cards are from before STU-DOING's card rewrite; I judged the current card from code. Recent lessons (teen), monitor card, LevelGate/BirthdayGate moments and the Class table view were not rendered.
- Contrast was judged by eye, not measured.
- Whether the daily challenge awards are paid anywhere outside the repo (database jobs not in migrations).
- Real phone heights with a browser toolbar: the fold judgement assumes 375 x 812 with the bar fixed at the bottom.
