# R14-ADMIN: independent review of the administrator portal after corrective round C10

Reviewer: independent (built nothing here, wrote none of R1-R13).
Code: `aurelia-cont` at HEAD `f20ac6f3` (main; Cloudflare deployment `c59d6481`, not opened: the captures and the code are the evidence). C10 read as `git log --first-parent d038e267..f20ac6f3`:
- the admin merge `6dd14f1f` (`aurelia/c10-adm`, 18 files): `TimeGridView.tsx`, `gridLayout.ts` (`belowCueChoice`, `belowCueLabel`, `daysInView`, `phoneKeyEntries`, `KEY_PHONE_ALL`), `pointsBreakdown.ts` (`chartPoints` closing point, `chartDomain`, `dayTicks(daysIn, lastDay)`, `totalSpans`), `PointsBreakdownChart.tsx`, `StudentOverviewTab.tsx`, new `src/lib/personTitle.ts`, `TodayAgenda.tsx` (26rem), `TeacherProfileAudit.tsx`, `DataTab.tsx`, `AssignmentByStudentView.tsx`, `AuditClipsTab.tsx`, `DemoAccessManager.tsx`, the previews `c7adm.ts` / `c8adm.ts` / `c9adm.ts`, and the suites `schedule-grid-c10adm.test.mjs` (new) and `-c9adm`;
- the lead's work in this area:
  - `f7081d63`: the section strip takes the page's measured column (`Page.tsx`, `Layout.tsx`, `index.css`); the crumb's link is `inline-flex items-center` (`AdminTopBar.tsx:145`); dialogs come in on the 280 ms overlay token and leave on 180 ms; a toast's height changes at once.
  - `c708ebe7`: `DESIGN_SYSTEM.md` names `schoolDateTime.ts` and `personTitle.ts`; `run.mjs` registers the new suite.
  - `38840a59`: the section strip drawn as `UnderlineTabs`.
- another session's Reception card, `c40b8b10` (`NowOnTv.tsx`, `receptionNow.ts`; in `ReceptionTab.tsx` "The TV's screen" follows the TV), merged by `161de724`. Reviewed as part of Reception.

Builder's note `status/C10-ADM.md` checked against code and captures, not trusted (section 3).
Screenshots: `aurelia-cont-shots/r14/admin/*.png` (21 files). They come from the new capture tool: real time, fonts awaited, ready and error honoured, a failed check drawn as a red band. No capture carries a red band. Compared with `r13/admin` and `r12/admin`.
Nothing was built, type-checked, served, tested or queried. No crop files were written (the review file is the only write), so small text is read from the full frames. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

Capture notes:
- The tool's clock is real: the captures' "today" is **Friday 4 December 2026**, not R13's Wednesday. The fixtures follow it. So Friday's only lesson is the cancelled 17:30 one, and the c7adm point rows cross into November (Process P-7, P-4).
- Seen for the first time: the home's Today at 1280 (P-2, after four rounds), the phone key with every entry, the crowded phone key, the teacher profile's audit log.
- Captures that do NOT show their state:
  - `c10-reception-1280` / `-390` do not show "Now on the TV" (it is on the Screen tab).
  - `c10-teacher-audit-390` ends at the tab strip; no audit row is in frame.
  - `c10-week2-1024x900` shows a box fitted to the first screen, not the window-sized box with "↓ 17:30" in the builder's table.
  - `c10-audit-log-1280` is still lifted past the page's end (P-5).
- Not captured this round: the points failed / empty / loading states; the Schedule's first screens at 1280 x 720 / 800; dark Schedule; the home at 1024 x 900; requests, approvals, Level Defence and access cards at 390 (fifth round); the class page; the List and Day views; the session dialogs.

## 1. Verdict

- Admin home: **91/100 - NEEDS REFINEMENT** (R13 91; bar 95)
- Directories and profiles (student, teacher, family): **89/100 - NEEDS REFINEMENT** (R13 89; bar 90)
- Class workspace, Schedule and session dialogs: **91/100 - PASS** (R13 88; bar 90)
- Reception, enrolment requests, approvals, Level Defence, data tools: **88/100 - NEEDS REFINEMENT** (R13 92; bar 90; Accessibility under 4)
- Admin navigation: **92/100 - PASS** (R13 92; bar 90)

C10 fixed R13's Major, and it is seen:
- **S19 (seen at 390).** The phone's key wraps under its title, every entry whole: "1 Starters Stars (Mon/Wed)" and "3 Tiếng Anh Giao Tiếp Thiếu Niên Nâng Cao (tối thứ Hai và thứ Tư, phòng 2)" on three lines (c10-schedule-390-first y 548-628; -scrolled y 70-152).
  - With more than three numbered classes, the key lists the classes on the days in view and its title says so: "Numbered boxes on the days in view:", then 2, 3, 4 and 5 (c10-schedule-390-crowded y 70-176).
  - Every number drawn in view is named on screen. After the page scroll the phone still shows 11:00 to about 19:45 (8.7 h).
- **H10 and P-2 (seen).** Today at 1280, beside the decisions, at last: the time above the class, the long name on two balanced lines (c10-home-today-1280, x 857-1216, y 202-246).
- **P11 (seen at 1280, dark and 390).** The last day's step has a day's width and is filled at the total (31, x 385-402). The axis is the whole month, with "Today" labelled. At 390, Total takes the first row and the four kinds sit 2 + 2.
- **P12 (teacher, seen):** "Thầy Hoàng / Minh Tuấn".
- **D2 (seen at 1280):** "22 Nov 2026, 10:00:00".
- **D3 and S20:** fixed in code.
- **P-6 (seen):** the 1024 x 768 after-scroll box is under the bar (key y 65-110, card foot y ~762).

The Schedule now passes (91). The home and the profiles score as in R13: what C10 fixed is seen, but the first full captures at 1280 show what the old frames hid.

One new Major, in Reception (not a C10 file):
- **R1.** "Now on the TV" is one `aria-live="polite"` region whose text changes every second ("Scene 5 of 23, on for 12 s", then "13 s", ...). A screen reader on the Screen tab hears it every second, for as long as the tab is open (`NowOnTv.tsx:27, 34, 59`).

New Minors:
- **H11:** at 1280 the home's decision rows hold their details to ~280 px, so "person" stands alone on a line.
- **S21:** on a day whose only lesson is cancelled, the first screen's pill says just "↓ Today 17:30".
- **S22:** the phone's filtered key re-fits the box mid-swipe (code).
- **S23:** the key reads "1 ... 3".
- **P13:** P12's Class column is still one word per line, and early in the month the phone chart is a 35 px sliver.
- **P14:** a point row dated outside its month draws the chart backwards (seen, from the fixture).
- **D4:** the audit log's Actor is eight characters of an id.
- **D5:** two toast systems; the old one is glass with an overshoot spring.
- **R2:** NowOnTv turns a failing read into "the TV is off"; Vietnamese above English; a raw UTC time.

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Today at 1280 is now seen and right: "LESSONS 2" on the decisions' rule (y 142), the time over each class, the long name on two balanced lines (c10-home-today-1280 x 857-1132, y 202-246). Not a 5 (Minor H11): the decision column at 1280 holds each detail to about 280 px, between the title cell's edge and two fixed columns. So "Bills, changes and lessons waiting for a / person" leaves one word on its line (y 487-509), and "1.350.000 ₫ owed from bills before / December 2026" breaks a date phrase (y 273-295) beside 184 px of figure and action columns left empty from the second line down (x 640-810). 1440 does the same ("850.000 ₫ owed from bills before / December 2026, for the family", c10-home-1440 y 809-830). |
| Information hierarchy | 15 | 5 | 15 | One decision first ("Start here", c10-home-1440 y 331-489), then the list, with Today beside it from 1280. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged: H5's scroll is smooth only at "full"; money is never animated; Off zeroes CSS transitions. |
| Functional completeness | 15 | 5 | 15 | Unchanged. "As read at 13:12" over the money group; Collected says what it counts (c10-home-today-1024x768 y 670). |
| Navigation (home links) | 10 | 5 | 10 | Unchanged. |
| Responsive | 8 | 5 | 8 | At 1024 x 768, one column: Today after the decisions, the time beside the name (container over 26rem; c10-home-today-1024x768 y 186-357). |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (code) | 5 | 4 | 4 | Carried: `calculate-payroll` runs on every home arrival (`useFinanceSummary.ts:63`). |
| Design consistency | 5 | 4 | 4 | Carried: the lead's emphasis is brass, "Needs a decision" on the profiles is warn. |
| **Total** | | | **91.0** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | P11 seen fixed: the last step a day wide at 31 with the fill at the total, "Today" at the day's start, then 8 / 15 / 22 / 29 Dec (c10-points-1280 y 655-855; the same in dark). P12's teacher fixed ("Thầy Hoàng / Minh Tuấn", c10-student-ended-1280 x 393-467, y 229-251). Not a 5 (Minor P13): the Class cell in the same row is still "Summer / Camp / 2026", one word per line (x 305-357, y 229-272), while Discount holds "None" in about 85 px. At 390, on the 4th, the month so far is a 35 px sliver at the chart's left edge: four steps, dots 9 px apart (c10-points-390 x 140-176, y 750-840). |
| Information hierarchy | 15 | 5 | 15 | The class, the month, the figures, the running total, the board. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged: `isAnimationActive={false}`, one `DataReveal`. Form saves on these screens use the old Radix toast (`StudentForm`, `TeacherForm`, `FamilyForm`: glass, overshoot spring; Minor D5). |
| Functional completeness | 15 | 5 | 15 | One failure, one retry (code unchanged; not recaptured). `chartPoints` trusts that every row's date falls in the month (Minor P14). Production's writers keep `month` equal to the date's month, so the broken frame is the fixture's fault. |
| Navigation and discoverability | 10 | 5 | 10 | Crumbs "Teachers > Cô Trần Thu Hà > Audit" (c10-teacher-audit-1280). |
| Responsive | 8 | 4 | 6.4 | 1 + 2 + 2 at 390, no figure alone (c10-points-390 y 280-645). Left: N9 (the child's name on two lines in the phone bar, y 8-47); B8 (the tools tab over the sign-in address "ha-preview@exampl / e.invalid", c10-teacher-audit-390 x 411-455, y 700-756); the phone chart sliver (P13). |
| Accessibility | 7 | 5 | 7 | Unchanged (h2 > h3 > h4; the Month label; the chart's spoken summary). |
| Performance | 5 | 4 | 4 | Unchanged: each block reads every month's rows to list the month names. |
| Design consistency | 5 | 4 | 4 | Two month pickers per class block (carried). The audit log names the actor by `actor_user_id.slice(0, 8)` ("user-pre", c10-teacher-audit-1280 x 1103, y 784; Minor D4). `profileKit.shortDate` is still its own en-GB writer. |
| **Total** | | | **89.4 = 89** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The phone key is now a clean three-line caption block under its title (c10-schedule-390-first y 548-628). The desktop key is one line at 1280 and 1366, two at 1024 (c10-schedule-scrolled-1024x768 y 77-101). Not a 5: S16's band still runs under every day for Saturday's "↑ 09:00" (c10-schedule-scrolled-1280x720 y 170-196); the key reads "1 ... 3" in every frame (Minor S23); the first screen's pill points at a cancelled lesson with no sign of it (Minor S21). |
| Information hierarchy | 15 | 5 | 15 | Every number drawn in view is named on screen, on desktop and phone, crowded week included (c10-schedule-390-crowded). |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing in the grid animates; the ↓ press is smooth only at "full" without the OS's request (`TimeGridView.tsx:1101`). Left: the phone's filtered key re-fits the box mid-swipe, so the hours jump by a key line while the finger moves sideways (Minor S22, code, not seen). |
| Functional completeness | 15 | 5 | 15 | `phoneKeyEntries` and `daysInView` are pure and swept; S20's choice and name live in `belowCueChoice` / `belowCueLabel`; the opening rule is unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive | 8 | 4 | 6.4 | S19 fixed at 390 (seen). Not a 5: B8's tools tab sits over the grid's bottom-right corner in every phone frame (c10-schedule-390-scrolled x 411-455, y 772-828, over Sunday's 19:00); S22 is phone-only. |
| Accessibility | 7 | 5 | 7 | The cue's name now says what it opens: "today's first lesson" or "lessons", with "(cancelled)" when only cancelled ones are there. The key's list keeps its label. Small: the visible "Today 17:30" is not one phrase inside the name (S21). |
| Performance | 5 | 5 | 5 | One more `getBoundingClientRect` per scroll frame on a phone; the days-in-view state is set only when it changes. |
| Design consistency | 5 | 5 | 5 | One title rule for the key ("Numbered boxes on the days in view:" only when filtered); the cue's pill reused. |
| **Total** | | | **91.4 = 91** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Unchanged, and clean where seen: one filled primary ("Open the requests"), outline buttons, one count grammar in the strip (c10-reception-1280 y 494-761, y 855); actions full width under their rows at 390 (c10-reception-390). "Now on the TV" is in no frame: code only. |
| Information hierarchy | 15 | 5 | 15 | "Next at the desk" first. On the Screen tab, "Now on the TV" sits above the TV's own screen, the right order. |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing new animates. The Data tab's "Logs loaded" uses the old Radix toast: `animate-spring-in` (`cubic-bezier(0.68, -0.55, 0.265, 1.55)`, 400 ms) and `.glass` (Minor D5). |
| Functional completeness | 15 | 4 | 12 | NowOnTv (Minor R2): a failed first read shows "Could not read what the TV is showing." with no Retry, and nothing says it tries again. After a good read, failing reads keep the old report. That report turns "stale" after 3 minutes and tells the admin "the TV is off, asleep or showing another app": a claim about the TV, made from a failure of the admin's own reads. |
| Navigation and discoverability | 10 | 5 | 10 | Crumbs "Home > Reception TV", "Home > Data". |
| Responsive | 8 | 4 | 6.4 | Reception at 390 is clean. Requests, approvals, Level Defence and access cards at 390: uncaptured for a fifth round. NowOnTv at 390: unseen. |
| Accessibility | 7 | 3 | 4.2 | D3 fixed (code: "View the change: update enrollment, 4 Dec 2026, 10:52:13"; "View details" got its ring). But Major R1: a polite live region that speaks every second. Also "Logs loaded / 30 log entries retrieved" is said twice, by the toast and by the live "30 entries" line (`DataTab.tsx:372-375, 654`). |
| Performance | 5 | 4 | 4 | NowOnTv reads `reception_settings` with `select("*")` every 5 s, the display token included, and re-renders every second while the tab is open. TanStack's default stops it in a hidden tab. Acceptable; noted. |
| Design consistency | 5 | 4 | 4 | NowOnTv puts the Vietnamese title above the English (`NowOnTv.tsx:49-50`), where DESIGN_CONTRACT rule 7 puts English first. It writes the TV build in raw UTC (`:70`) beside the rule `DESIGN_SYSTEM.md` now names (`schoolDateTime.ts`). "Reading..." where the house writes "…". Two toast systems (D5). |
| **Total** | | | **87.6 = 88** | |

### 2.5 Admin navigation

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | The group heading stays whole at the menu's top in the Schedule frames ("CLASSES & LESSONS" y 99 at 720 / 650). The lead's section strip is drawn on no admin page captured (each admin section has one member), so it is not judged here. |
| Information hierarchy | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12 | Dialogs on the overlay token: 280 ms in, 180 ms out (`tailwind.config.ts` `hec-in` / `hec-out`), zeroed at Off and under reduced motion (`index.css` `--hec-motion-overlay: 0.01ms`). The shell still mounts the old Radix toaster beside sonner (`App.tsx:1-2, 158`; D5). |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | The crumb's link is centred in its 44 px box (`AdminTopBar.tsx:145`, `inline-flex items-center`). |
| Responsive | 8 | 4 | 6.4 | B8 (N7) is still open: the tools tab covers content in three phone frames this round. |
| Accessibility | 7 | 4 | 5.6 | N12 not fixed: the reveal still fits against the menu's full height, not the height above the 2.5 rem fade (`Layout.tsx:134, 139, 437`). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Carried: the edge shade is passed by hand, not built into `UnderlineTabs`. Two toasters in one shell (D5). |
| **Total** | | | **92.0** | |

## 3. R13 findings: state now

| R13 finding | State | Evidence |
|---|---|---|
| **Major S19** the phone key showed its first entry only | **Fixed, seen** | The `TimeGridView.tsx` key block is `flex-col` on a phone, with a `flex-wrap` list, names `whitespace-normal break-words`, and `--grid-box-w` set before the header is measured. c10-schedule-390-first / -scrolled: both entries whole. c10-schedule-390-crowded: four entries for the days in view, under the filtered title. Residue: S22 (code), S23. |
| Minor P11 edge step, one tick, orphan figure at 390 | **Fixed, seen** | `chartPoints` always closes at `max(lastDay, last.d) + 1`; `chartDomain` is the month; `dayTicks` labels the last day drawn ("Today"). c10-points-1280 / -dark-1280: the step from x 385 to 402 at 31, filled. c10-points-390: Total on its own row, then 2 + 2. Residue: the phone sliver (P13); no guard against a row outside the month (P14). |
| Minor P12 the teacher on three lines | **Fixed for the teacher; not for the class** | `keepTitleWithName` + `text-balance`: "Thầy Hoàng / Minh Tuấn". The Class cell beside it is still "Summer / Camp / 2026" (c10-student-ended-1280 x 305-357). The rate's note is held to 11rem. |
| Minor H10 the long name over three lines at 1280 | **Fixed, seen** | The 26rem container rule (`TodayAgenda.tsx:226-233`); c10-home-today-1280 y 202-246, two lines. |
| Minor S20 the cue named a cancelled lesson | **Fixed in the name (code); the visible pill not** | `belowCueChoice` / `belowCueLabel`. On a day with only a cancelled lesson the name says "(cancelled)", but the pill reads "↓ Today 17:30" (c10-schedule-390-first y 712-733) or "↓ 17:30" (c10-schedule-first-1024x768 x 706-778, y 613-633). New Minor S21. |
| Minor D2 device-way dates on the teacher profile and three screens | **Fixed, seen at 1280** | `TeacherProfileAudit.tsx`, table cell and phone row; c10-teacher-audit-1280 "22 Nov 2026, 10:00:00". The 390 frame shows no audit row. The builder declined the three local en-GB helpers and the scan extension, with reasons (C10-ADM "Not done"). That is fair. |
| Minor D3 "View" the same in every row | **Fixed (code)** | `DataTab.tsx:686-691, 716-720`: the visible word first, then an sr-only tail; "View details" has its ring. |
| Process P-2 Today not in the 1280 capture | **Fixed, seen** | c10-home-today-1280. `c9adm.ts` sets ready only when Today's heading and first row are on the first screen. |
| Process P-6 1024 x 768 box not under the bar | **Fixed, seen** | c10-schedule-scrolled-1024x768: the key at y 65-110, the card's foot at y ~762 of 768. `unfaithful` no longer exempts a capped lift. |
| Process P-5 audit log lifted past the page's end | **Not fixed (artefact)** | c10-audit-log-1280: the menu ends at y 773, the page is blank under y 680. |
| Process P-7 the preview's today follows the real date | **Not fixed, and now it shows** | The suite models a Wednesday (`schedule-grid-c10adm.test.mjs:51`); the captures are a Friday. The cancelled lesson moved to "today" (S21's case), and the c7adm points fixture now crosses into November (P14's frame). |
| Process P-4 fixtures disagree | **Worse in one frame** | `adminWorld.ts:158-161` dates rows `day(-3)` and `day(-6)` with this month's `month`. On 4 Dec, `day(-6)` is 28 Nov, and c10-student-ended-1280's chart is drawn backwards (P14). |
| Minor S16 the cue band under every day | **Not fixed** | c10-schedule-scrolled-1280x720 y 170-196. |
| Minor N7 / B8, N9, N12 | **Not fixed** | B8 seen in three phone frames; N9 in c10-points-390 y 8-47; N12 in `Layout.tsx:139`. |
| Code: `ChartFrame` title sized by a descendant selector | **Not fixed** | `PointsBreakdownChart.tsx:217` still has `className="[&_h4]:text-hec-h3"`; lead line 2 not done. |
| Code: `schoolDateTime.ts` recorded as the one writer | **Fixed** (lead) | `docs/DESIGN_SYSTEM.md` s.12, `c708ebe7`. The new NowOnTv already breaks it (R2). |
| Code: c9adm section 6 (`new Function` copy of `insideScrollBox`) | **Fixed** | Dropped. |
| Code: suites assert source text | **Not fixed, grown** | `schedule-grid-c10adm.test.mjs:127-147, 172-176, 225-254, 279-295`: exact class strings as regexes. Sections 1-3 also test the pure functions for real; that part is worth keeping. |
| Carried: edge shade in `UnderlineTabs`, payroll on every home arrival, `whenOf`, `formatVND` in RowItem `numeric`, `CUE_TARGET_OVERLAP`'s 44 | **Not fixed** | As in R13. |

C10-ADM's claims against the evidence:
- **Borne out:**
  - S19 at 390: both entries whole, about nine hours after the scroll (8.7 h seen).
  - The filtered key and its title.
  - H10 and P-2 at 1280.
  - P11 at 1280, in dark and at 390.
  - P12's teacher.
  - D2 at 1280.
  - P-6: the box under the bar.
  - No red band in any capture.
- **Not borne out:**
  - "c10-schedule-390-first / -scrolled: '1 Starters Stars' and '2 Tiếng Anh…'". The captures read **1 and 3** (S23).
  - "c10-week2-1024x900: window-sized with '↓ 17:30' (the corrected claim)". The frame shows a box fitted to the first screen: its foot at y ~895, "↑ 2 earlier" and "↑ 15:00", no ↓ cue (c10-week2-1024x900). The C9 claim was withdrawn, and its correction is wrong for this capture too. The mode follows the weekday the tool runs on, so neither statement holds in general, and the note should not claim either.
  - "the Class and Teacher columns get the room back": the teacher did; the class did not (P13).
  - "c10-schedule-390-crowded: the classes numbered on Wednesday to Friday only". The frame's days in view are Friday to Sunday. Harmless, but it is the P-7 pattern again: the note describes the suite's Wednesday, not the capture.
- **Understated:**
  - The filtered key re-fits the box whenever the days in view change, including in the middle of a sideways swipe (S22).
  - S20 fixed the name; the visible pill still says nothing of the cancellation (S21).

## 4. New findings, most severe first

No Blocker.

**[Major R1] "Now on the TV" is a polite live region whose text changes every second: a screen reader is talked over for as long as the Screen tab is open**

Evidence (code; the card is in no capture):
- `src/components/admin/reception/NowOnTv.tsx:34`: the card's outer `div` carries `aria-live="polite"`.
- `:27`: a 1 s `setInterval` sets `nowMs`.
- `:59`: the first `li` is one string, `[v.position, "on for " + shortDuration(v.onForSeconds)].join(", ")`. Its text node changes every second ("Scene 5 of 23, on for 12 s", "... 13 s", ...). `shortDuration` gives seconds under a minute and minutes after, so the text changes every second for the first minute of every scene, then every minute.
- Each 5 s read also swaps the title, the video line and "Next: ..." when the TV moves on.
- A live region announces text changes inside it (the default `aria-relevant="additions text"`).

Why it matters:
- An admin using a screen reader on Admin > Reception > Screen hears a counter every second.
- The counter queues ahead of every other polite message on the page, save toasts included, and never stops while the tab is open.
- Nothing in the card needs announcing on a timer. Only a change of state might: the TV went quiet, a video failed.

Fix (`NowOnTv.tsx`):
- Remove `aria-live` from the card.
- Add one visually hidden `<p role="status">`. Set its text only when the state or the video tone changes ("The TV stopped reporting 3 minutes ago", "A video did not play on the TV, so it moved on"), never with the seconds.
- Keep the visible counter outside any live region.
- Add a case to `reception-now.test.mjs`: two reads one second apart in the same scene produce the same announced sentence.

**[Minor H11] At 1280, the home's decision rows hold their details to ~280 px between two fixed columns: an orphaned word, a broken date phrase, empty space beside them**

Evidence:
- c10-home-today-1280:
  - "Problems in Reports > Checks": "Bills, changes and lessons waiting for a / person" (y 487-509), with "person" alone.
  - "Trần Minh Quân": "1.350.000 ₫ owed from bills before / December 2026" (y 273-295).
  - "Nguyễn family": three lines (y 369-413).
  - From the second line down, the figure and action columns beside them are empty (x 640-810).
- c10-home-1440 y 809-830: the same at 1440.
- Code: `AdminAlerts.tsx:915` (`ROW_GRID`: `1.25rem | minmax(0,1fr) | 3rem | 8.5rem`) and `:937` (the detail sits inside the second cell only, with no `text-pretty`).

Why it matters:
- This is the flagship's first column at the most common laptop width.
- Every row costs one or two extra lines, so fewer decisions fit on the first screen.
- The orphaned word is a craft fault the brief names.

Fix (`AdminAlerts.tsx`, `RowBody`):
- Move the detail out of the title's cell into its own grid row spanning the text, figure and action columns (`col-start-2 col-end-5 row-start-2`). The title row keeps its figure and action on its line.
- Add `text-pretty` to the detail.
- At 1280 every detail above then fits one line (about 490 px of room).
- Recapture c9adm-home-today at 1280 and c7adm-home at 1440.

**[Minor S21] On a day whose only early lesson is cancelled, the first screen's pill says "↓ Today 17:30" and nothing else**

Evidence:
- Friday has one lesson, and it is cancelled: "1 lesson (1 cancelled)", the box struck through, "17:30 ⦸".
- The first screens point at it with the pill alone: c10-schedule-390-first "↓ Today 17:30" (x 169-266, y 712-733); c10-schedule-first-1024x768 "↓ 17:30" (x 706-778, y 613-633).
- `belowCueChoice` falls back to the cancelled lesson, and `belowCueLabel` puts "(cancelled)" only in the name. `BelowCue` draws `${word} ${time}` (`TimeGridView.tsx:510, 541`).
- The name ("Show today's first lesson, below the window: 17:30, ... (cancelled)") does not contain the visible "Today 17:30" as one phrase. A speech user's "click Today 17:30" may not match (WCAG 2.5.3).

Why it matters:
- The cue answers "where are today's lessons?". On this day the true answer is "none runs; one cancelled at 17:30".
- The pill sends the admin down to a cancelled lesson as if it were the day's work.

Fix (`TimeGridView.tsx`, `BelowCue` and its call):
- Pass `cancelled`, true when every chosen lesson is cancelled.
- Draw the time struck through, with the `Ban` glyph the box uses: "↓ Today ~~17:30~~ ⦸".
- Or, when nothing at the opening runs and a later lesson that day does, point at that one instead.
- Start the name with the visible words: "Today 17:30: show today's first lesson, below the window, ...".
- Add a case to `schedule-grid-c10adm`: a day with one cancelled lesson; the pill's text says it is cancelled.

**[Minor S22] The phone's filtered key re-fits the box in the middle of a sideways swipe, so the hours jump vertically by a key line (code, not seen)**

Evidence:
- `TimeGridView.tsx:1007-1021`: `read` sets `inViewSig` from the box's scroll, sideways included. `phoneKeyEntries` filters the key by it, so `keySig` changes.
- `:900-902`: `useLayoutEffect(() => fitRef.current(true), [keySig])` then re-fits the box.
- The key is in the sticky header, in flow above the hours. When it gains or loses an entry (about 20 px a line), every lesson below moves by that much while the finger is still moving sideways. `touched` stops the re-opening, not this shift.
- It happens only with four or more numbered classes in the period (`KEY_PHONE_ALL = 3`). A real week with several 17:30 classes reaches that.

Why it matters:
- Content that jumps under a gesture is the layout shift the motion rules exist to prevent.
- The admin loses the lesson they were looking at.

Fix (`TimeGridView.tsx`; `gridLayout.ts` if a helper helps):
- Either reserve the filtered key's height for the period: work out the most lines any days-in-view set needs (there are few sets, one per column the view can stop on) and set it as `min-height` on the key block.
- Or, in the `keySig` layout effect, read the header's height before and after and add the difference to `el.scrollTop` in the same commit.
- Add a modelled case: a swipe from Monday to Sunday leaves the hour under the finger in place.

**[Minor S23] The key reads "1 ... 3": a skipped number in every capture**

Evidence:
- Every Schedule frame: "1 Starters Stars (Mon/Wed)", "3 Tiếng Anh Giao Tiếp ..." (c10-schedule-scrolled-1280x720 y 77; c10-schedule-390-first y 576-620).
- `classNumbers` numbers every class of the period by its first lesson, so Movers Sparks (Tue) is "2". Its boxes always have room for its name, so the number 2 is never drawn.

Why it matters:
- A reader sees "1" and "3" and looks for "2", which is nowhere on the screen or in the key.
- C5 made the numbers width-proof because the key was then off screen. Since C9 the key sits in the box's header, so that reason has weakened.

Fix (`gridLayout.ts` `classNumbers`, `TimeGridView.tsx` `markerOf`):
- Number only the classes that have a numbered box, in the order of their first lesson.
- Keep a grow-only map for the mounted period, so a class keeps its number while the window changes within a session.
- Alternatively, keep the period-wide order and let the key show the gap ("2 Movers Sparks (shown by name)"). The first is simpler.

**[Minor P13] P12 left the Class column at one word per line; on a phone, the whole-month axis makes the month so far a sliver**

Evidence:
- c10-student-ended-1280: "Summer / Camp / 2026" (x 305-357, y 229-272), beside a Discount column holding "None".
- c10-points-390 (x 140-176, y 750-840): on 4 December, four days of steps fill about 35 px of a 270 px plot, the dots 9 px apart. The ticks are under the frame's edge and not seen.

Why it matters:
- The first is the orphaned single word again, in the row C10 fixed.
- The second makes the first week of every month unreadable on a phone: about a quarter of the time.

Fix:
- `StudentOverviewTab.tsx` (Ended table): give the Class `Td` `text-balance` and `min-w-[8rem]`.
- `pointsBreakdown.ts` / `PointsBreakdownChart.tsx`: when the plot is under about 400 px, end the axis at `max(lastDay + 1, min(daysIn + 1, 15))`: the first half-month, then the whole month, with "Today" still labelled.
- Measure the width the frame gives (`ChartFrame` or a ResizeObserver), keep the choice pure, and add a case to the suite.

**[Minor P14] A point row dated outside its month draws the running total backwards (seen; the fixture's fault, but the chart has no guard)**

Evidence:
- c10-student-ended-1280 y 766-900: a dot on the 1st at 17, a flat line at 17 to x 826, a dot at day 28 at 10, and a vertical line running down out of the frame. The line goes back from day 28 to day 1.
- `adminWorld.ts:158-161`: the rows are dated `day(-3)` and `day(-6)` with this month's `month`. On 4 December, `day(-6)` is 28 November. Its day of month, 28, is drawn as 28 December, and it comes before the 1 December row in the series.
- `chartPoints` (`pointsBreakdown.ts:167-179`) reads only `day.slice(8, 10)` and keeps the series' order.
- Production's writers set `month` from the row's own date (`pointsHelper.ts:41-42`; the SQL writers use `to_char(v_date, 'YYYY-MM')`).
- For a short time before 6 Jan 2026, `month: monthKey()` was written beside a UTC `date` (`4c838b85`), so an early-morning award on the 1st of a month may disagree. Not queried.

Why it matters:
- The frame meant to show P12 shows a broken chart.
- One inconsistent row would draw a line that contradicts the total above it: a truth fault on a child's record.

Fix:
- In `chartPoints`, keep only points whose `day.slice(0, 7)` is the chart's month, sort them by `d`, and clamp `d` to `[1, daysIn]`.
- `runningTotalByDay` still counts every row in the figures, so the total stays what the month column says. When a row is left off the line, add one quiet line under the chart: "1 entry dated outside December is in the total, not on the line".
- Fix the fixture: date the rows inside `month`, or set `month` from each row's date.
- Add a case to the suite.

**[Minor D4] The teacher profile's audit log names the actor by eight characters of an id**

Evidence:
- `TeacherProfileAudit.tsx:105, 121`: `log.actor_user_id?.slice(0, 8) || "System"`.
- c10-teacher-audit-1280: ACTOR "user-pre" (x 1103, y 784). In production this is eight hex characters.
- The Data log shows no actor at all.

Why it matters:
- A forensic record exists to answer "who changed this?". Eight characters of a uuid do not answer it, and nothing on the page maps them to a person.
- Everywhere else, the admin names people.

Fix:
- Read the actors' names with the rows: one `profiles` or `users` lookup for the distinct `actor_user_id`s, through the caller's client so RLS still applies.
- Show the name ("Cô Nguyễn Thị Lan (admin)"); "Someone no longer on the staff list" when the lookup finds no row; "System" for null.
- Keep the id in a `title` for the owner.

**[Minor D5] Two toast systems in the admin: 29 files use the old Radix toast, which is glass, has an overshoot spring and sits bottom-right over the tools tab**

Evidence:
- c10-audit-log-1280: "Logs loaded / 30 log entries retrieved" at the bottom right (x 877-1263, y 790-884), covering the tools tab (x 1262-1280).
- The sonner toasts the lead tuned sit at the top right (`ui/sonner.tsx:24`).
- `ui/toast.tsx:17, 26`: the viewport is `sm:bottom-0 sm:right-0`; the toast is `glass` (a 40 px backdrop blur) with `data-[state=open]:animate-spring-in` (0.4 s, `cubic-bezier(0.68, -0.55, 0.265, 1.55)`, an overshoot).
- MOTION_SYSTEM bans bounce and glass outside the student's reward spring (lines 52 and 110).
- Users (`grep useToast` in `src/components/admin`): `StudentForm`, `ClassForm`, `TeacherForm`, `FamilyForm`, `EnrollmentManager`, `EnrollmentRequestsManager`, `AnnouncementManager`, `SessionGenerator`, `DataTab` and 20 more.
- `DataTab.tsx:372-375` raises a toast for a read whose count the page already gives in a live line (`:654`), so a screen reader hears it twice.
- Motion judged from code: reduced motion zeroes the spring (`index.css:1958-1964`), and Off zeroes every animation.

Why it matters:
- After saving a student, the admin gets a different message, in a different place and with a bounce, from the one after recording an enrolment change.
- It is the same thing done two ways, in the core forms, and it covers the tools tab.

Fix:
- Point `toast()` in `@/hooks/use-toast` at sonner through a thin adapter mapping `{ title, description, variant }` to `toast.success` / `toast.error`. The 29 callers stay as they are.
- Remove the old `<Toaster />` from `App.tsx`.
- Drop the "Logs loaded" toast: the "30 entries" line already says it.
- Record the adapter in `DESIGN_SYSTEM.md`.

**[Minor R2] NowOnTv: a failing read becomes "the TV is off"; Vietnamese above English; the build time in raw UTC; a loading line with no Retry**

Evidence (code):
- `NowOnTv.tsx:15-16`: `refetchInterval: 5000`, `retry: false`.
- After one good read, later failures keep `read.data`, and `describeTvNow(read.data, nowMs)` turns `stale` after 3 minutes (`receptionNow.ts:40, 77`). The card then says "Last report 4 min ago: the TV is off, asleep or showing another app.", though the TV may be fine and the admin's own reads are what fail.
- With no data, the error line has no Retry (`:37`).
- `:49-50`: the main line is `v.titleVi || v.titleEn`, with the English beneath. DESIGN_CONTRACT rule 7 is English first, Vietnamese beneath.
- `:70`: `v.build.replace("T", " ").replace("Z", " UTC")` writes a raw ISO time in UTC. `DESIGN_SYSTEM.md` s.12, added this round, names `schoolDateTime.ts` as the one writer of a moment on admin screens.
- `:37`: "Reading..." where the house writes "…", and not shaped like the card.

Why it matters:
- A claim about the TV made from the admin's own network failure sends someone to reception for nothing. That is the brief's "a failed read that looks like" a real state.
- The other three are house rules this round wrote down.

Fix (`NowOnTv.tsx`, `receptionNow.ts`):
- When `read.isError`, say "Could not read the TV's report. Trying again every 5 seconds." with a `Try again` button (`refetch`).
- Never apply the stale rule to data older than the last failed read: pass `read.dataUpdatedAt` and `read.isError` to `describeTvNow`, and return a `state: "unread"`.
- English title first, Vietnamese beneath in `text-hec-ink-soft`.
- `dateTimeText(v.build)` ("3 Dec 2026, 21:10").
- A two-line skeleton while loading.
- Add cases to `reception-now.test.mjs`.

**[Process]**
- **P-7 (second round, now visible).** The captures run on the real date, but the suites model R13's Wednesday (`schedule-grid-c10adm.test.mjs:51`).
  - A fixture's "today" lands on whatever weekday the shoot runs. This round that put the cancelled lesson on "today" (S21), turned 1024 x 900 into a fitted box (against the note), and pushed a point row into November (P14).
  - Fix: pin the preview's today for the Schedule and profile screens. `hanoiToday` is already a helper; let the preview set `globalThis.__hecNow` as the calculators' suites do, and have the suites model that same day.
- **P-5 (third round).** The audit-log capture is still lifted past the page's end.
- **Status table.** In three places the note describes the suite's model where it should describe the capture (the "1 and 2" entries, "Wednesday to Friday", "1024 x 900 window-sized").

**[Code quality, small]**
- `schedule-grid-c10adm.test.mjs` asserts exact `className` strings with regexes (`:127-135, 251-254, 292-295`). Reordering a class fails it; a change of behaviour that keeps the string passes it. The pure-function cases in the same file are the part worth keeping.
- `PointsBreakdownChart.tsx:217` still sizes `ChartFrame`'s title with `[&_h4]:text-hec-h3` (lead line 2, carried for a second round).
- `DESIGN_SYSTEM.md` s.12 says "a person's title stays with their name (`personTitle.ts`)", but only the Ended table applies it. No other caller was seen breaking the rule; the doc states a rule that the code applies in one place.

**[Minor] Carried, unchanged:** S16's band, B8 (N7), N9, N12, the edge shade in `UnderlineTabs`, payroll on every home arrival, `whenOf`, `formatVND` strings in RowItem `numeric` fields, `CUE_TARGET_OVERLAP`'s hard-coded 44.

## 5. Genuinely good: keep

- **The phone key's two modes.** Up to three classes it lists every entry; beyond that, the classes on the days in view, and its title says so. Every number on screen is named on screen at every width. `daysInView` counts a column that is only partly shown, so the key never lists less than the view shows.
- **`--grid-box-w` set before the header is measured.** The wrapped key's lines are counted in `dayRow` at the width they are drawn, so the floor and the opening hold.
- **The chart's closing point and the month axis.** A day is an interval. "Today" is labelled where the line stops. The tooltip names the closing point as the last day drawn, never the day after. The phone's 1 + 2 + 2 comes from `totalSpans`, not a special layout.
- **`keepTitleWithName`:** pure, safe with both NFC and NFD text, and a no-break space rather than a layout hack.
- **The 26rem container rule** in Today: one number, and the right result at 1024, 1280 and 1440.
- **D3's label-in-name:** the visible word first, then the row, sr-only.
- **The previews' own readiness checks** (`data-preview-error` for a missing key entry, a box not under the bar, Today not on the first screen), and a capture tool that honours them. They are why R14 could trust its frames.
- **NowOnTv's `select("*")`.** It reads before the migration is pasted and treats a missing column as "not set up", following the AGENTS rule for code that ships ahead of its migration.

## 6. Could not judge

- Motion: reduced motion was forced. Everything is judged from code: the ↓ press, H5, the chart's `DataReveal`, dialogs at 280 / 180 ms, the old toast's spring.
- "Now on the TV" in any state: it is on the Screen tab, which no capture opens.
- Uncaptured screens and states: the teacher audit log on a phone (the frame ends at the tab strip); requests, approvals, Level Defence and access cards at 390; the class page; the Day and List views; the session dialogs; this round's points failed and empty states.
- Whether production holds point rows whose `month` and date disagree (P14): not queried.
- S22 on a real device (judged from code only), and screen-reader output for R1 (judged from the ARIA rules, not heard).
- Screen-reader output in general; 768 px; 200 % zoom.

## 7. What would raise each score to its bar

- **Home (bar 95; at 91):**
  - H11: the detail as its own row across the figure and action columns, with `text-pretty`. Visual to 5: +4, 95.
  - Then a payroll-free "Collected" (Performance) and one emphasis colour (Consistency): +2.
- **Directories and profiles (bar 90; at 89):**
  - P13: `min-w-[8rem] text-balance` on the Class column, and the half-month axis for the phone chart. Visual to 5: +4, 93.4, a pass.
  - Then D4 (name the actor) and one month picker per block (Consistency).
- **Class and Schedule (passes at 91):**
  - Keep it with S21 (the pill says cancelled) and S22 (no vertical jump on a swipe: Responsive and Animation).
  - Then S23 and S16's band for Visual.
- **Reception and tools (bar 90; at 88; Accessibility at 3):**
  - R1: no timer in a live region, one status sentence on a change of state. Accessibility to 4 or 5: +1.4 to +2.8, 89 to 90.4.
  - R2: a failed read said as one, with a Retry; English first; Hanoi time. Functional and Consistency to 5: +4, a pass at about 93.
  - D5 for Animation.
- **Navigation (passes at 92):**
  - Keep it with N12: fit the reveal against `navBox.height - 40` in both branches.
  - Then D5's single toaster (Consistency), N9, and a decision on B8.
