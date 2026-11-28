# R4-STUDENT-HOME: independent review of STU-HOME round 4 and the student navigation

Reviewed: HEAD `4da6537d` (contains `aurelia/stu-home-r4` via merge `ab0e3d21`, and the lead's toast fix `5c2aba9a` in `useLoginChallenge.ts`), the round's diff `git diff ab0e3d21^1 ab0e3d21 -- src` (22 files), the package against its base (`a553c4d7..HEAD`), R3-STUDENT-HOME, the STU-HOME status "Round 4", and the seven round-4 screenshots in `scratchpad/aurelia/review/r4/`. One older shot (`../w/h-stu-teen-dark-1280.png`) was used only to compare the old "Also open" cards; it predates round 4. Motion is judged from code, not seen (reduced motion forced in every screenshot). No database was queried: every statement about the database is read from `supabase/migrations/`, which AGENTS.md calls authoritative.

## 1. Verdicts

- Student home, teen and junior: **77/100 - NEEDS REFINEMENT** (R1 70, R2 76, R3 76)
- Student home, young and early: **77/100 - NEEDS REFINEMENT** (R1 67, R2 76, R3 77)
- The learning journey and progress ring: **84/100 - NEEDS REFINEMENT** (R1 74, R2 77, R3 81)
- Student navigation: **80/100 - NEEDS REFINEMENT** (R3 80; nothing in it changed this round)

Round 4 did what R3 asked: no XP is promised for the check-in on any screen or toast, the streak figures wait for their read and fail honestly, one homework request feeds the list and the badge count, the teen's shared card no longer carries a child title, the "Also open" cards became a calm list. The homes do not move up because this review found three things the earlier reviews missed or under-rated: "This week" shows NEXT week on every Sunday (today, 29 Nov, is a Sunday), the Achievements tab still promises a "+5 XP bonus" that, by the migration tree, a child's insert can never pay, and "Tap an earned badge to show it on your profile card" puts the badge on no card. None of the four interfaces reaches its bar; 95 needs most categories at 5 and none here is exceptional yet.

## 2. Scoring

### 2.1 Student home, teen and junior

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The "Also open" list is a real improvement over the four boxed cards with four buttons (h-stu-teen-1280.png y 728-1025 against ../w/h-stu-teen-dark-1280.png); split balanced (main ends ~1180, aside ~1160). Junior "Up next" holds one row beside the taller challenges, leaving ~120 px of blank under it (h-stu-junior-1280.png y 1180-1300); on the Achievements tab the guide card starts at y 910 while the left column's hairline is at 878 and its heading at 924 (h-stu-achievements-1280.png). |
| Information hierarchy and usability | 15 | 4 | 12 | Greeting, one hero with one primary button, the rest as quiet rows, Up next: the page answers "what next" at once on both widths. The status says "7 things are open." while the page shows the hero and four rows with no "and 2 more" (h-stu-teen-1280.png y 273 vs 728-1025; HomeSections.tsx:89). |
| Animation and interaction (from code) | 15 | 4 | 12 | Press compression on rows and hero (pressClass, 100 ms, off under Off and reduced motion); class-table scroll smooth only at "full" with focus moved (TeenHome.tsx:71-78). Ring, journey and count remember per page load only; the teen Seal and junior InkCheck on the finish card redraw on every mount. |
| Functional completeness | 15 | 3 | 9 | R3's three Majors are closed, but: the week strip shows next week every Sunday (useLoginChallenge.ts:60, Finding 1); the Achievements tab promises "+5 XP bonus" for early hand-in that a child's insert cannot pay (Finding 2); featuring a badge puts it on no card (Finding 3); the check-in challenge is drawn from the streak read even while it is unread or failed (Finding 4). |
| Navigation and discoverability | 10 | 4 | 8 | "All homework", the check-in link, the class-table switch that now takes you to the table; nav unchanged (2.4). |
| Responsive behaviour | 8 | 4 | 6.4 | Clean at 375 (h-stu-teen-375.png, h-stu-junior-375.png): rows drop the "Open" word and keep the chevron, homework first, bar clear. 1024 not rendered. |
| Accessibility | 7 | 4 | 5.6 | Rows are real 56 px buttons with focus rings; loading shapes are `role="status"`; the class table gets focus on arrival. The row's whole content is the button's name, including "Due tomorrow" from a badge, which reads well. Share toasts are English only. |
| Performance | 5 | 4 | 4 | One `get_student_homeworks` request now (StudentDashboard.tsx:189-208); but the side-effect cache write inside the queryFn can stamp the homework page's entry fresh with an older list (Finding 5). |
| Design consistency | 5 | 4 | 4 | One title rule everywhere including the shared image (by routing); teen and junior differ only where the brief says. |
| **Total** | | | **77** | |

### 2.2 Student home, young and early

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Warm and tidy: bilingual ribbon "Quiz Warrior / Chiến binh đố vui" beside the ring (h-stu-young-375.png y 205-300), the early first screen with "Open my homework" and Listen above y 625 (h-stu-early-375.png). Pip still stands alone in a ~110 px row between the card and his line on the young phone (h-stu-young-375.png y 745-860). |
| Information hierarchy and usability | 15 | 4 | 12 | Homework first after the greeting in both; "6 other things are open" on the young hero; early has no list, one door. |
| Animation and interaction (from code) | 15 | 4 | 12 | StarJar drops once per child per load, Pip breathes only at "full" with a loop slot. The young ribbon's InkRing draws from 0 on every mount (YoungHome.tsx:189, InkRing.tsx:232), against MOTION_SYSTEM s.6 (Finding 7). |
| Functional completeness | 15 | 3 | 9 | Streak figures now wait for their read and fail with Retry (WeekStrip.tsx:78-98, BadgeShelf ready/failed), which closes R3 F2. But the strip is the one picture of the week for these bands and on Sundays it shows the coming week, while the young WeekPath beside it uses isoWeek and shows this week (Finding 1); a failed streak read hides all 18 badges, not just the three it decides (Finding 9). |
| Navigation and discoverability | 10 | 4 | 8 | Early four big doors; young Me and More. |
| Responsive behaviour | 8 | 4 | 6.4 | No overflow at 375; two-line Vietnamese day letters fit under 36-44 px circles (h-stu-early-375.png y 1295-1370). |
| Accessibility | 7 | 4 | 5.6 | 72 px early targets, Listen buttons, the strip read as a list of sticker days, loading strip a polite status. |
| Performance | 5 | 4 | 4 | Nothing new queried; the badges reuse the one homework read. |
| Design consistency | 5 | 4 | 4 | Vietnamese now under day letters, path dates, ribbon title, class lines. Left in English: WeekPath's fallback titles "Homework" / "Class" (WeekPath.tsx:40, 48), the share toasts (ProfileShareCard.tsx:97, 108, 110). |
| **Total** | | | **77** | |

### 2.3 The learning journey and progress ring

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The goal "180 XP to go" in the display serif is now the path's centre (h-stu-teen-1280.png y 870-905; h-stu-junior-1280.png y 862-900); teen rows read "Next level" / "After that" beside the number. The teen current level still appears in the ring ("LEVEL 4") and the journey ("Level 4"), as designed. |
| Information hierarchy and usability | 15 | 5 | 15 | Ring carries the number, journey the way, the distance printed once and emphasised; nothing repeated in one row for teen. |
| Animation and interaction (from code) | 15 | 4 | 12 | Draw over 560 ms from the remembered value, ticks 200 ms, breath only with a loop slot at "full", calm draws, off instant (JourneyPath.tsx:131-138, 182-215; LivingRing.tsx:87-106). Memory is per page load, so every app open draws again. |
| Functional completeness | 15 | 4 | 12 | States right (ProgressPanel.tsx:230-254). Junior at level 9: the "later" step is level 11, untitled, and prints "11  Level 11", because `plainNumbers` is decided from level+1 only (ProgressPanel.tsx:292; Finding 10). |
| Navigation and discoverability | 10 | 4 | 8 | n/a beyond its place. |
| Responsive behaviour | 8 | 4 | 6.4 | Stacks cleanly at 375 (h-stu-teen-375.png y 1090-1345). |
| Accessibility | 7 | 4 | 5.6 | `<ol>` with state words from the dictionary, `aria-current="step"`, ring `role="img"`; the ring's label is English for every band. |
| Performance | 5 | 5 | 5 | Pure, no query, module memory. |
| Design consistency | 5 | 4 | 4 | Leaf growing, brass only on the current node. |
| **Total** | | | **84** | |

### 2.4 Student navigation

Unchanged since R3 (last student-nav commit e6a5c562; navSections.ts touched only by b095396e for teachers). R3's table stands: Visual 4, Hierarchy 4, Animation 4, Functional 4, Navigation 4, Responsive 4, Accessibility 4, Performance 4, Consistency 4 = **80**. Open: items are `<button onClick={navigate}>` not links (StudentNavBar.tsx:223, 263, 352), `aria-label="Student"` English only (253, 320), the "Class" group without My Classes (navSections.ts:392-393). Seen in r4 shots: the rail lights "Me" on Achievements (h-stu-achievements-1280.png), bilingual bar labels for young and early (h-stu-young-375.png, h-stu-early-375.png). The More sheet and the desktop group menus were not rendered.

## 3. R3 findings: state

| R3 # | Finding | State | Evidence |
|---|---|---|---|
| 1 Major | Check-in "+1 XP" never paid | **Fixed (on every screen)** | No `xpReward` on the check-in (StudentDashboard.tsx:334-341); DailyChallengesCard never prints XP for id "1" (DailyChallengesCard.tsx:86-90); HowToEarnXP row removed (HowToEarnXP.tsx:9-11); toast now "Streak: N days" (useLoginChallenge.ts:183-185, lead commit 5c2aba9a). The refused insert itself stays (useLoginChallenge.ts:134-146): owner's decision. Same defect class found elsewhere: Finding 2. |
| 2 Major | Streak badges "not earned" on a failed/slow read | **Fixed** | Hook returns `streakLoading/streakFailed/streakRetrying/refetchStreak` (useLoginChallenge.ts:203-210); `readFailed` from all three reads (83); BadgeShelf ready/failed/retry include it on the Achievements tab (StudentDashboard.tsx:581-584) and young home (YoungHome.tsx:238-246); profile card streak null until ready (StudentDashboard.tsx:617-618). Residue: the check-in challenge (Finding 4), all-or-nothing shelf (Finding 9). |
| 3 Major | Shared card printed a child title | **Fixed by routing** | HEC Docs only where `levelTitleFor` is non-null; teen and above 10 capture the on-screen card (ProfileShareCard.tsx:52-89). The hec-docs template still prints `levelTitle` for everyone (lead item). |
| 4 Minor | Cash 0 while paused offline | **Not fixed** | StudentWallet.tsx:57 `?? 0`, 96 `isLoading` (now another agent's file). |
| 5 Minor | Same RPC twice | **Fixed** | Verified (c). New small race: Finding 5. |
| 6 Minor | Sunday shows next week | **Not fixed; raised to Major** | useLoginChallenge.ts:60, Finding 1. |
| 7 Minor | Teen journey "5 Level 5" | **Fixed for teen** | ProgressPanel.tsx:292-328; h-stu-teen-1280.png y 860-955 "5 Next level", "6 After that". Junior edge: Finding 10. |
| 8 Minor | English-only lines | **Mostly fixed** | Day letters T2..CN (WeekStrip.tsx:27), path dates (WeekPath.tsx diff), ribbon title (levelTitle.ts:26-42), card labels (ProfileShareCard.tsx:117-126). Left: WeekPath fallbacks, share toasts. |
| 9 Minor | Period not said on young/junior class blocks | **Fixed** | `class.monthYou`, `class.monthNear`, `class.monthPodium` (student.ts:449-451; Classmates.tsx:95-121). |
| 10 Minor | Nav items are buttons | **Not fixed** | StudentNavBar.tsx unchanged (shell). |
| 11 Minor | Failed class read looked like no class | **Fixed** | Classmates.tsx:61-74; NoTerm / BeforeJoined not failures (useClassmates.ts:192). Loading still draws nothing (Finding 15). |
| 12 Minor | Teen empty main column, no next step | **Partly** | "See what you handed in" on the finish card when there is done work (NextThing.tsx:192-198). Not rendered in any r4 shot; the half-empty column cannot be re-judged. |
| 13 Minor | Unused import; tour focus | **Fixed** | `motion` import gone; tour traps Tab and returns focus (WelcomeTour.tsx diff, `aria-modal`). |
| 2.4 | "Class" group without My Classes | **Not fixed** | navSections.ts:392-393. |

## 4. New findings, most severe first

1. **[Major] "This week" shows next week on every Sunday, in every band.** Evidence: `useLoginChallenge.ts:60` `dayjs().startOf("week").add(1, "day")`; dayjs weeks start on Sunday (no `weekStart` in `src/lib/date.ts`), so on a Sunday the seven dates are the coming Monday to Sunday: a child who checks in on Sunday gets no sticker, and the stickers of Monday to Saturday vanish. The young home's WeekPath beside it uses `startOf("isoWeek")` (WeekPath.tsx:30-31), so on Sundays the two "this week" blocks on one screen show different weeks. Also `today` is the device's day, not Hanoi's (`useLoginChallenge.ts:22`), while the challenges use Hanoi. The screenshots are dated Sunday 29 Nov but the preview injects `weekActivity`, so the defect is invisible there. Why it matters: for early and young children the strip is the only picture of their week; this round's whole point was that the strip says only what is true. Raised from R3 Minor because this round edited this hook and left the one line. Fix: `const weekStart = dayjs().tz().startOf("isoWeek")` and `const today = todayKey()` (both in `src/lib/date.ts`); add a Sunday case to the hook's test if one exists. File: `src/hooks/useLoginChallenge.ts`.

2. **[Major] The Achievements tab still promises a bonus a child's insert cannot pay: "Early Submission +5 XP bonus".** Evidence: HowToEarnXP.tsx:28 (rendered on the Achievements tab of StudentDashboard, every band). The only award is the child's own client inserting `point_transactions` with `type: "early_submission"` (HomeworkSubmission.tsx:187-203), its error not read, followed by the toast "Handed in early: +5 XP" (HomeworkSubmission.tsx:216; studentPages.ts:53). The type is allowed since 20261023090000, but the table's only write policies are "Admins can manage" and "Teachers can manage transactions for their classes"; students have SELECT only (20251107052426, policies at lines 25-50; no later student INSERT policy in the tree). The teacher path only reverses the bonus (HomeworkGradingList.tsx:362-410). So the row is refused by RLS and `early_submission_rewards` is written with a null `point_transaction_id`. Not checked against the live database. Why it matters: exactly R3 finding 1 in another row of the same guide: a child is told points arrive that never do. Fix now: remove the "+5 XP bonus" row from HowToEarnXP (HowToEarnXP.tsx:28) and tell the owner of HomeworkSubmission.tsx that its toast promises the same; the owner decides whether early hand-in pays, and paying it is a server-side award (a trigger on submission, or an rpc), after which the row can return. While there, verify "+50 Focus XP" (it is paid: `_lib/attendance-effects.ts:98`, service role) and keep it. File: `src/components/student/HowToEarnXP.tsx` (package); `src/components/student/HomeworkSubmission.tsx` (other owner).

3. **[Major] Featuring a badge puts it on no card.** Evidence: the Achievements tab says "Tap an earned badge to show it on your profile card." (StudentDashboard.tsx:596-600, `badges.featureHelp`), the medallion then reads "On your card" with a brass outline (AchievementBadges.tsx:205-219), but ProfileShareCard takes no badge (ProfileShareCard.tsx:26-36) and the page passes none (StudentDashboard.tsx:612-620); nothing in git history ever drew one. h-stu-achievements-1280.png: the card shows name, title, three figures, watermark. Why it matters: the child does the thing the page invites, the page says it worked, and the card under it is unchanged; the shared image too. Fix: pass the featured badge (`featuredBadgeId` resolved through the badge list) into ProfileShareCard and draw its medallion and name in the card's header row (on screen, so the teen capture carries it; the HEC Docs template needs an optional `badge` field, else route that case to the capture as for teens); or, if the owner does not want it, remove `onFeatureBadge`, the help line and "On your card". Files: `src/components/student/ProfileShareCard.tsx`, `src/pages/StudentDashboard.tsx`.

4. **[Minor] The daily check-in challenge is drawn from the streak read while it is unread or failed.** Evidence: StudentDashboard.tsx:334-341 reads `streakData.hasCheckedHomeworkToday` / `canClaimReward`, which are the hook's zeros while loading and after a failure; DailyChallengesCard counts it ("0 of 2 done today"). A junior who checked in sees "not done" and a wrong count whenever the streak read is slow or failed. Fix: include challenge "1" only when `streakReady`; when `streakFailed`, drop it from the list (the week strip beside it already says the streak could not be loaded).

5. **[Minor] The homework page's cache entry can be stamped fresh with an older list.** Evidence: `queryClient.setQueryData(studentHomeworkKey(studentId), list)` runs inside the queryFn (StudentDashboard.tsx:203), so it runs even for a fetch react-query has cancelled or superseded (an invalidation with `cancelRefetch` does not stop this queryFn, which ignores the signal). If an older response lands after a newer one (slow network, hand-in from the home's HomeworkDetailDialog during a refetch, HomeworkDetailDialog.tsx:71), the homework page opens within its 2-minute staleTime on the pre-hand-in list. Rare, not wrong in the normal order. Fix: record `const startedAt = Date.now()` at the start of the queryFn and write only when `(queryClient.getQueryState(key)?.dataUpdatedAt ?? 0) < startedAt` and `!signal.aborted` (take `{ signal }` from the queryFn context).

6. **[Minor] "7 things are open" beside five visible things.** h-stu-teen-1280.png and h-stu-junior-1280.png: status y 273 says 7; the hero and four rows show 5; `others.slice(0, 4)` (HomeSections.tsx:89) with no count of the rest. Fix: when `others.length > 4`, a quiet last row "2 more in All homework" linking to `/student/assignments`, or put the total in the link ("All homework (7)").

7. **[Minor] Three home animations redraw on every mount.** The young ribbon's InkRing draws from 0 over 420 ms on every visit and tab return (YoungHome.tsx:189; InkRing.tsx:232, no memory); WeekPath's done ticks (InkCheck, 240 ms) and the finish card's Seal (teen, ~700 ms) and InkCheck (young/junior) do the same. MOTION_SYSTEM s.6: "nothing replays on a re-mount with unchanged data". Fix: the ribbon uses `LivingRing` with `id={\`young-ribbon-${studentId}\`}` (size 56, stroke 5); the ticks and the Seal take a once-per-id memory like StarJar's `dropped` set.

8. **[Minor] Streak framed as something to keep, including where the early band reads it.** `challenge.checkin.body` "Open your homework page to keep your streak" (student.ts, junior home) and the guide's tip "Open your homework page every day to keep your streak going." (HowToEarnXP.tsx:111, the Achievements tab of every band, early included). Brief I4: a streak is never framed as something to lose. Fix: "Opening your homework page adds today's sticker." / "Each day you open your homework page adds a sticker to your week." with Vietnamese drafts.

9. **[Minor] A failed streak read hides all 18 badges.** BadgeShelf shows the error in place of the whole shelf when `streakFailed` (StudentDashboard.tsx:582-583, YoungHome.tsx:239-240), though the streak decides three. Honest, but heavier than needed for a 7-year-old. Fix: pass `streakKnown` into AchievementBadges and render the three streak medallions as "could not check" (neutral, with the retry once at the shelf's foot); the other fifteen as usual.

10. **[Minor] Junior at level 9 reads "11  Level 11".** `plainNumbers` is decided from level+1 (ProgressPanel.tsx:292) but applied to the "later" step too; at level 9 the next (10) is titled and the later (11) is not, so the row repeats its number. Fix: decide per step: `levelTitleFor(n, band) === null` inside `step()`.

11. **[Minor] Wallet cash 0 while its read is paused offline** (R3 F4, carried): StudentWallet.tsx:57, 96. Fix as R3 said; tell the wallet's owner.

12. **[Minor] Pip alone on a row on the young phone** (carried): h-stu-young-375.png y 745-860. Fix: below 420 px put Pip at 64 px beside his line (one row: Pip, then the line), not on a row of his own above it.

13. **[Minor] Share: English-only toasts; the teen capture may drop an uploaded photo.** ProfileShareCard.tsx:97, 108, 110 hard-code "Shared!", "Profile card saved!", "Failed to capture profile card" (young and early read Vietnamese beneath). html2canvas is called without `useCORS` (84-87): a built-in avatar is same-origin, an uploaded photo from storage is not and is then left out of the image (not rendered here; could not judge). Fix: copy keys with Vietnamese; `useCORS: true` and a fallback to the initials when the image cannot be drawn.

14. **[Minor] Class blocks draw nothing while loading** (Classmates.tsx:75): the podium arrives late at the foot and shifts what is below it. Fix: a compact SkeletonCard shaped like the podium while `loading`.

15. **[Minor] Achievements tab columns start at different heights.** h-stu-achievements-1280.png: left hairline y 878, heading 924; the guide card top y 910. Fix: put the guide in the same Section frame (hairline, heading row) or align its card top with the left heading.

16. **[Minor] Navigation** (carried, shell): links not buttons, English `aria-label`, "Class" group without My Classes.

## 5. Verified in code

**(a) Does any screen or toast still promise XP or points that no code awards? Partly.**
- The check-in: no. The home's challenge has no XP (StudentDashboard.tsx:334-341) and the card refuses to print XP for id "1" whatever it is passed (DailyChallengesCard.tsx:86-90); h-stu-junior-1280.png shows "Daily check-in / Open your homework page to keep your streak" with no figure; HowToEarnXP has no check-in row (h-stu-achievements-1280.png, HowToEarnXP.tsx:12-53); the toast says only "Streak: N days" (useLoginChallenge.ts:181-186). The refused `type: "engagement"` insert is still made (useLoginChallenge.ts:134-146), its error unread: nothing shown depends on it.
- Other promises on the same tab: "+5 XP bonus" for early hand-in: **not paid by any code a child's login can run** (Finding 2). "+50 Focus XP" for five lessons in a row: paid by `_lib/attendance-effects.ts:98` (service role). "+1-10 XP" categories and "+1-100 XP" homework: teacher-awarded paths, not traced further.
- Home figures ("120 / 300 XP", "180 XP to go", "420 stars", "You: N points this month") are the points summary's and the board's, not promises.

**(b) Streak, week strip, streak badges while loading and after failure.**
- Loading (`streakLoading`: no data and no error, also when paused offline): the strip draws its heading and seven skeleton circles with the day letters, as a polite `role="status"` "Reading your week" (WeekStrip.tsx:87-98); no best, no StreakLine (HomeSections.tsx:127); junior Pip gets no streak (JuniorHome.tsx:207); badge shelf shows medallion placeholders (BadgeShelf.tsx:58-71) on the Achievements tab and the young home; the profile card's streak tile is a skeleton and Share is disabled (ProfileShareCard.tsx:169-180, 200).
- Failed (`streakFailed`: the query errored, or any of its three reads returned an error, `readFailed`, useLoginChallenge.ts:83, 208): the strip shows the heading, then ErrorState "We couldn't load your week." / "Your days are safe. Nothing was changed." with Retry calling `refetchStreak`; no circles, no "0 days"; the badge shelf shows its error with one Retry that refetches every failed read (StudentDashboard.tsx:533-537); the card's streak is a dash with "The streak could not be loaded." and Share stays disabled.
- Not gated: the daily check-in challenge (Finding 4). Wrong on Sundays even when answered (Finding 1). Not rendered in any r4 screenshot: judged from code.

**(c) The merged homework request.**
- The list: identical. The queryFn calls the same `fetchStudentHomework` (studentHomework.ts:42-49) with a client whose `rpc` calls `supabase.rpc(fn, args)` as a method (keeps `this`) and returns the untouched `{data, error}`; a PostgREST builder's `.then` resolves the same object, so the function's error check and mapping run exactly as before and it still throws on error.
- The graded count: the same filter: `(raw?.submissions || []).filter(s => s.status === "graded").length` over the same response (StudentDashboard.tsx:200-201) as the old `(data?.submissions || []).filter(...)` inside `student-achievement-data`. The old query threw on the rpc error; now a homework failure makes `achievementError` true through `homeworkError` (StudentDashboard.tsx:296), so the shelf still fails rather than counting 0.
- The cache: the query lives at `["student-assignments", id, "with-graded"]`, below the list's key, so every existing invalidation (`["student-assignments"]` in ProfilePicker, ProfileSwitcher, ClassHomework, HomeworkSubmission, VideoHomeworkSubmission; `["student-assignments", id]` in HomeworkDetailDialog, LessonQuizPlayer) reaches it. The list written to `studentHomeworkKey(id)` has the same shape every other reader of that key stores (StudentAssignments.tsx:31, AssignmentsList.tsx:32, StudentRecord.tsx:46 all use `fetchStudentHomework`), so it cannot be the wrong shape. It can go stale in two ways: the homework page's own refetch is no longer seen by the home until the home's own entry is stale (2 min) or invalidated, a small drift that did not exist when both shared one entry; and the write runs even for a superseded or cancelled fetch, so an older response landing late can stamp the page's entry fresh (Finding 5). Neither changes what the server returns.

**(d) Nothing shames.**
- No red, no "late": past-due work keeps its plain date in a neutral badge (NextThing.tsx:65-71, HomeSections.tsx:32-35; h-stu-teen-1280.png "Due Fri 27 Nov" on Sunday 29 Nov); warn (amber) only for today and tomorrow; `hw.stat.late` / `hw.section.late` keys exist but no home file uses them (grep).
- Ranks: early sees only the class total "this month" (Classmates.tsx:78-87); young the top three and "You: N points this month", no rank number; junior the podium plus the one above and the one below, no rank number, and in last place only the one above plus their own weekly gain (106-141), which is the brief's G4 design, though a last-placed child can still infer it; teen sees ranked tables only after choosing "Class table" (TeenHome.tsx:135-161). No rank on any home by default for the younger three.
- Streak pressure, early band: none on the early home: no count, no best, no StreakLine (EarlyHome.tsx:225-232), Pip gets no streak. The early band can still meet "keep your streak going" on the Achievements tab's guide (Finding 8).

**(e) Teen Share.** For a teen (any level) or any band above level 10, `templateTitleMatches` is false and the image is `html2canvas(cardRef.current, { backgroundColor: null, scale: 2 })` (ProfileShareCard.tsx:83-88): the ink card only, not the button or the help line. It contains the child's avatar (initials if none), full name, status message if set, "LV N" (no title for teens), Total XP, Level, current Streak (Share is disabled until the streak is known, so never a skeleton or a dash), and "Happy English Club". Nothing about another child: no classmates, no rank, no board, no featured badge (Finding 3). Shared via `navigator.share` as `<name>-profile.png`, else downloaded. Note for the owner: the image carries the child's full legal name and photo; that is unchanged from before and is the owner's decision. Possible missing uploaded photo: Finding 13 (not rendered).

**(f) Every animation on the home** (motion judged from code, not seen). "Off" is forced by `prefers-reduced-motion` (motion.ts:68-79), so reduced motion behaves as Off everywhere below.

| What | Duration | Repeats | Calm | Off / reduced |
|---|---|---|---|---|
| Page entrance (`hec-page-enter`, BandHome) | 320 ms fade + 8 px rise | once per child and tab per page load (`useEnterOnce`) | plays (fade and rise) | none (index.css:2212, 2229) |
| Welcome (greeting) | items 240 ms, all within 600 ms | once per Hanoi day per child per device | fade together, no rise | at once |
| LivingRing (junior/teen) | 560 ms draw + 140 ms opacity | from the last value per id per page load; every app open draws again | draws | final ring |
| CountTo (XP under the ring) | 560 ms | from last shown per id per page load | counts | figure at once |
| JourneyPath line / new ticks | 560 ms shared by segments; ticks 200 ms | per id per page load | draws | at once |
| JourneyPath current-node breath | 3.2 s opacity loop | infinite, only with a loop slot | none | none |
| Pip breath / hop | 3.4 s 6 px loop; hop = reward spring on a mood change | breath infinite with a loop slot; hop per mood change | none | none |
| LiveDot (young WeekPath "Next") | 2.4 s opacity loop | infinite, with a loop slot | none | none |
| StarJar stars (early) | reward spring, staggered within ~0.32 s | once per child per page load | none (full only) | none |
| InkRing (young ribbon) | 420 ms draw | **every mount, from 0** (Finding 7) | draws | at once |
| InkCheck (WeekPath done stops; young/junior finish) | 240 ms | every mount (Finding 7) | draws | at once |
| Seal (teen finish) | ~700 ms ring, tick, pulse | every mount (Finding 7) | plays | finished |
| pressClass (hero, rows, Listen) | 100 ms scale 0.98 | per press | plays | none |
| Row hover colour | `duration-hec-1` | per hover | plays | colour only |
| Skeleton pulse (`hec-skeleton`) | 1.6 s alternate | infinite while loading (exempt loop) | pulses | still |
| Teen class-table scroll | browser smooth scroll | per click | instant | instant |
| LevelGate / BirthdayGate moments | reward spring; calm 240 ms fade; overlay 280 ms | once per level / birthday visit | fade | at once |

At most two slot-holding loops on a screen (useLoopSlot): young = Pip + LiveDot; junior = Pip + journey breath; teen = journey breath (+ Pip only if chosen). No animation touches a money figure.

## 6. Fresh review, per band

- **Teen.** A credible briefing for a 14-year-old: one line, one hero, a calm list instead of a wall of buttons, a number-only ring, "Next level / After that". What would embarrass it now: the count above saying 7 while five are shown, and a Sunday strip that has forgotten the week.
- **Junior.** Balanced at 1280, homework first on the phone, challenges honest about XP. The check-in line still says "keep your streak", and the challenge count can be wrong while the streak read is out.
- **Young.** Bilingual throughout, the ribbon title now in Vietnamese, the path and strip honest when loading or failing. Pip alone on a phone row; the ribbon ring redraws on every visit; on Sundays the path and the strip disagree about which week it is.
- **Early.** The best of the four: first screen is the homework button and Listen, no numbers but stars, no streak count. The week strip is the early child's only picture of time, which is why Finding 1 is Major.

## 7. What is genuinely good and must not be lost

- Every figure on the home waits for its own read and fails with Retry, now including the streak: no 0, no "not earned", no "0 days" from an unread read.
- One `get_student_homeworks` request, the list built by the unchanged shared function, the count by the unchanged filter.
- The "Also open" list: whole-row 56 px buttons, plain dates, warn only for today and tomorrow, one primary button on the page.
- The journey's goal as the centre of the path, printed once; teen rows that say what a step means.
- No XP promised for the check-in anywhere; the comments say exactly why.
- The class block's period said ("this month") in every band, and a failed board said as a failure.

## 8. Could not judge

- Motion: from code only. Dark mode in round 4 (no r4 dark shot); 1024 and 1440; the streak loading and failed states, the class board failed, the finish card with "See what you handed in", a teen at level 4 and 12 pressing Share, the More sheet, the desktop group menus, any wallet (no economy class in the made-up data): none rendered.
- Whether production refuses a child's `point_transactions` insert (Finding 2) and the `engagement` type: read from the migration tree; no database was queried.
- Whether html2canvas drops an uploaded avatar from the teen's image (Finding 13).
- The made-up data's "Level 4 at 120 / 300 XP" beside "420 Total XP", and stickers on Monday and Tuesday on a Sunday, are fixture values, not the page's.

## 9. What it would take to reach the bar

Bars: homes and journey 95, navigation 90, no category under 4. 95 means at least seven of nine categories at 5.

**Teen and junior (77 -> 95):**
- Functional completeness 3 -> 5: Findings 1, 2, 3 and 4 fixed; the finish card and failed states rendered and checked.
- Visual craftsmanship 4 -> 5: no blank under a one-row Up next (let challenges and Up next share the column height or stack them), the Achievements columns aligned (Finding 15), a dark round-4 render that holds.
- Information hierarchy 4 -> 5: the count matches what is shown (Finding 6).
- Animation 4 -> 5: ring, journey and count remembered per child per day (fx owner), Seal and ticks drawn once (Finding 7).
- Performance 4 -> 5: Finding 5's guard.
- Accessibility 4 -> 5: bilingual toasts and labels, nav links (shell).
- Navigation, responsive, consistency 4 -> 5: nav as links with the Class group fixed; a 1024 render; one week rule shared by strip and path.

**Young and early (77 -> 95):**
- Functional completeness 3 -> 5: Finding 1 (the strip and the path agree on the week, in Hanoi time), Finding 9 (three badges "could not check", not eighteen hidden).
- Animation 4 -> 5: the ribbon on LivingRing with an id; ticks once (Finding 7).
- Visual 4 -> 5: Pip beside his line on the narrow young phone (Finding 12).
- Consistency 4 -> 5: Vietnamese for the last English lines (WeekPath fallbacks, share toasts), and the guide's streak tip reworded for every band (Finding 8).

**Journey and ring (84 -> 95):** Finding 10; ring and journey memory per child per day rather than per page load (fx); the ring's spoken label in Vietnamese beneath for the bands that read it; a dark render. That puts visual, animation, functional, accessibility and consistency within reach of 5.

**Navigation (80 -> 90):** links with `aria-current` instead of buttons, a bilingual landmark label, the "Class" group renamed or My Classes placed in it, and the More sheet and group menus rendered at 375 and 1280 to be judged.
