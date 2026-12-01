# R10-TEACHER: the teacher portal, round 10 (after C6)

Reviewer: independent, read-only. I built none of this and wrote none of the earlier reviews.

- **Code read** at HEAD `208b345d` (main). Candidate `ecd01f44`, deployed at https://3fd63c03.happy-class-mate.pages.dev (not opened: judged from the repo and the captures).
- **Diffs read:**
  - the C6 teacher merge `656438a8` (`aurelia/c6-tch`: `b60212ed`, `bfda2b8e`, `21a42671`, `440e9d64`, `dca022cf`, `6a42e76f`, `5842a987`, `b4afffdb`, `ea0caa7d`, `8a7a9982`);
  - the lead's integration fix `c4a45165` (NowNext's comment);
  - the lead's shell changes that reach teachers: `e6aa6000` (staff `<main>` is `overflow-x-clip`; the sidebar re-reveals its current entry; a teacher's "Classes" crumb is plain text), `6a6a5ab0` (phone top bar `phoneTitle`), `04fc0a96` (`UnderlineTabs` underline is a Web Animations FLIP);
  - the voice session's `1c835205` (`RollCallLessonAction`'s gate, `VoiceStatusPill`'s motion), named as theirs below.
- **Screenshots looked at, every one I rely on:**
  - after: `r10\teacher\home-links-390`, `-1024`, `-1280`, `class-materials-1280`, `class-next-failed-1280`, `class-between-1280`, `journal-class-note-1280`, `payroll-unavailable-1280`, and `r10\shell\teacher-class-390`;
  - before: `r9\teacher\home-390`, `home-1024`, `journal-1280`; `r8\teacher\c4-register-failed-390`, `c4-class-390`.
- **Conditions:** made-up data, reduced motion forced, 390 px is a phone frame. The fixture's odd times ("00:00 to 00:00" on the home's Today rows, a lesson "00:00 - 01:08") come from the fixture shifting lessons around a 02:00 capture, not from the pages.
- **What I did not run:** no tsc, vite, tests or dev server; git read-only.
- **Motion is judged from code, not seen.**

## 1. Verdict

| Interface | R9 | R10 | Bar | Result |
|---|---|---|---|---|
| Teacher home | 92 | **93** (93.0) | 95 | NEEDS REFINEMENT |
| Attendance page | 91 | **91** | 95 | NEEDS REFINEMENT |
| Register sheet | 92 (92.4) | **85** (85.0) | 95 | NEEDS REFINEMENT |
| Assignments and grading, incl. video review | 87 (87.4) | **87** (87.4) | 90 | NEEDS REFINEMENT |
| Class page, in-lesson tools, materials | 87 (87.4) | **87** (87.0) | 90 | NEEDS REFINEMENT |
| Teacher navigation | 84 | **83** (83.0) | 90 | NEEDS REFINEMENT |
| Payroll page | 86 | **86** (86.0) | 90 | NEEDS REFINEMENT |

One Major (N1, the register's failure toast). Nothing passes.

### What C6 and the lead got right, checked in code and, where captured, on screen

- **R8 N3 is fixed and seen.** The failed footer says "Not saved" once, in the badge; the sentence is "Your marks are still here. Try again sends them again." (`class-next-failed-1280.png` y 735-780; `AttendanceDrawer.tsx:1245`). R8's capture (`c4-register-failed-390.png` y 622-705) said it three times.
- **R9 N6 is fixed and seen.** Between lessons Live engagement is one still line with a grey dot, no meter and no figure (`class-between-1280.png` y 270-387; `shell\teacher-class-390.png` y 358-526). Only Present and Late count as here (`LiveEngagementHUD.tsx:46-49, 188`); "No child is marked here yet." when nobody is.
- **R9 N2's false sentence is gone.** The Materials tab now says Language support is where you choose the class, and uses the menu's words (`class-materials-1280.png` y 657-871). The home's hero link says "Resources", the page it opens (`home-links-1280.png` y 543).
- **R9 N3 is fixed in code.** Next lessons reads `useRegisterNotes` with the same "can still save" rule as the home and shows the note's badge and action (`ClassLessonsBlock.tsx:97-103, 142, 148`). Not seen (section 7).
- **R9 N5's wording is fixed:** "Register saved · Sunflowers (Tue/Thu evening), 11:09 lesson", with a real no-break space before "lesson" (checked in the bytes of `AttendanceDrawer.tsx:371`).
- **R9 N7's first half is fixed and seen.** The class note sits inside the Class journals tab (`journal-class-note-1280.png` y 457-527, under the tabs at y 387).
- **R9 N8 is fixed in code.** The launcher comment says what is true, and a `ResizeObserver` on `<main>` and its first eight children replaces the body-wide `MutationObserver` (`ClassroomToolsLauncher.tsx:143-145, 330-345`).
- **R9 N4 is fixed in code by the lead.** The staff `<main>` is `overflow-x-clip`, so `sticky` inside a page pins (`Layout.tsx:671-675`); the lead reports the lesson report's phone bar pinned at 390. No R10 teacher capture shows the tools tab lifting above it.
- **R9 N9 is fixed in code by the voice session (`1c835205`).** The daily reading is a quiet link among the NOW card's links (`NowNext.tsx:167`), hidden from a teaching assistant twice over (no `linksFor` for a TA, and `useLeadsLessons`, `RollCallLessonAction.tsx:41-45, 59-76`). `VoiceStatusPill` draws its dot still at Off and under reduced motion, in stepped opacity at Calm, and only scales at Full (`VoiceStatusPill.tsx:59-69`).
- **The payroll page's unavailable Amount Earned is a quiet body-size line in code** (`TeacherPayroll.tsx:418-422`). Not seen (section 7).
- **The tab underline is a WAAPI FLIP:** transform only, 200 ms (`motionDur.tab`), skipped at Off and under reduced motion, runs only when the active tab changes (`UnderlineTabs.tsx:57-80`). That matches MOTION_SYSTEM §5 (`TabIndicator`: moves at Full and Calm, jumps at Off). Motion judged from code.

### Why nothing passes

1. **The register's failure state, now seen for the first time with a toast, hides its own Try again and its own words** under the error toast for about four seconds, and a screen reader hears the error twice (N1, Major).
2. **R9 N1 is claimed fixed and is not.** The capture made to prove it shows "Leaderboard" alone on its line at 390 and at 1024, and the 1024 card is 44 px taller than in R9 (N2).
3. **New small truths:**
   - the failure line now says "the server said" for words the app wrote (N4);
   - Live engagement's folded chips still judge engagement when no lesson runs (N5);
   - Excused is now drawn like Absent (N6).
4. **The lead's crumb fix made "Classes" a second "current page"** for sight and for screen readers (N3).
5. **Three of the eight R10 captures do not show the state they are named for** (N12): the row's "Not saved" is under the open sheet, the payroll capture shows a real figure, and the phone title capture uses an id too short for the new rule.
6. **Lead-owned carry-overs are still open:**
   - no "My classes" (a class page lights "Home");
   - `journal_collaboration` opens a bare Journal (now logged as A42, with a reason);
   - the toast's 400 ms height transition and its position over the tools tab (R8 N7, R9 N5).

## 2. Checks carried from R9

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes** | "Saved" and the toast only in `onSuccess` (`AttendanceDrawer.tsx:348-373`). |
| A failure said once, with its retry in reach | **No** | The footer's `role="alert"` (`:1296-1301`) and `toast.error` (`:376`) say the same words; the toast sits on Try again (`class-next-failed-1280.png`; N1). |
| TA restrictions | **Yes** | Hero links teacher-only (`TeacherDashboard.tsx:182-196`). The voice session's daily reading is now gated too (`RollCallLessonAction.tsx:41-45`). |
| Absent red with its word | **Register yes; HUD no** | The register keeps red Absent. Live engagement draws Absent, and now Excused, as a faint struck-through chip (N6). |
| Teacher motion within 200 ms on repeated tasks | **Mostly** | Tab FLIP 200 ms, tools tab 140 ms, note badges fade once. Sonner's toast is still 400 ms with height (R8 N7). |
| Money never animated, truncated or invented | **Yes** | Payroll: nothing animates; the unavailable figure is words, not "0" (`TeacherPayroll.tsx:418-422`). |
| Class and lesson context on every link | **Mostly** | Hero links and Materials links carry `?class=`; Language support says it does not. `journal_collaboration` is still bare (`NotificationBell.tsx:142-143`; KNOWN_ISSUES A42). |
| The register and proof (AGENTS.md) | **Unchanged** | No C6 diff touches the proof lock, the marks or the save. C6 changed two strings in the drawer and nothing else. |

## 3. Scores

### Teacher home: 93/100 (93.0; R9 92, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | 1280 stays tidy: one line of links (`home-links-1280.png` y 543), card 291 px (y 296-587). Below xl the C6 grid leaves "Leaderboard" alone:<br>• 390: y 640, card 414 px (y 263-677) against R9's 370 px (`r9\home-390.png` y 263-633);<br>• 1024: y 683, card 431 px (y 296-727) against R9's 387 px (`r9\home-1024.png` y 296-683). N2. |
| Information hierarchy and usability | 15 | 5 | 15 | NOW card, one filled action, Needs you, Today. Unchanged and right. |
| Animation and interaction (code) | 15 | 5 | 15 | No entrance; the state fades once on change (200 ms); the tools tab 140 ms, transform only. |
| Functional completeness | 15 | 5 | 15 | Links carry class and lesson; the voice link is gated for a TA. |
| Navigation and discoverability | 10 | 5 | 10 | Home → deck, roster, resources, grading, board in one tap each. |
| Responsive behaviour | 8 | 4 | 6.4 | 390 and 1024 orphans seen. 768, the TA home and the voice link in the grid were not captured. |
| Accessibility | 7 | 4 | 5.6 | 44 px targets, `<time>`, live state announcement. No keyboard walk captured. |
| Performance | 5 | 5 | 5 | One counted read; the voice read dedupes on one key. |
| Design consistency | 5 | 5 | 5 | Fixed since R9: "Resources" names the page it opens, and "Lesson deck" matches the menu's Teaching materials → Lesson decks. |

### Attendance page: 91/100 (R9 91, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Not recaptured. R8's double green badge is unchanged in code. |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged. The register it opens has N1; scored on the register. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | "N changes not saved" is still this device's count (R6 Minor 15). |
| Navigation and discoverability | 10 | 4 | 8 | No keyboard walk. |
| Responsive behaviour | 8 | 5 | 8 | From code only, as in R9. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged. |

### Register sheet: 85/100 (85.0; R9 92.4, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The failed footer is right now (y 735-780). But at 1280:<br>• the header's third card, "Lesson deck", sits alone on a second row with the right half empty (`class-next-failed-1280.png` y 176-246; N7);<br>• the error toast lies on the footer (x 892-1248, y 797-868; N1). |
| Information hierarchy and usability | 15 | 4 | 12 | In code Try again is the failed state's one primary. On screen only a 7 px strip of it shows above the toast (y 790-797), and the alert is cut at "The server d" (x 892). N1. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged; sonner's 400 ms with height (R8 N7) is still a Minor. |
| Functional completeness | 15 | 4 | 12 | Was 5. The alert now names the server as the source of words the app wrote (a network failure becomes "the server said: Failed to save attendance."; N4). |
| Navigation and discoverability | 10 | 4 | 8 | Closing a `?session=` sheet still returns focus to `<body>` (R7). |
| Responsive behaviour | 8 | 4 | 6.4 | The 375 × 812 capture is still missing (sixth round). The failed state at 390 with the app's toast is not captured. |
| Accessibility | 7 | 4 | 5.6 | Was 5. The failure is announced twice: by `role="alert"` (`:1296`) and by sonner's live region. The focused Try again is mostly under the toast. N1. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged. |

### Assignments and grading, incl. video review: 87/100 (87.4; R9 87.4, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | No change in C6 and no capture. |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged: two tab strips and the eyebrow above the list on a phone. |
| Animation and interaction (code) | 15 | 5 | 15 | The tab strips now move by the WAAPI FLIP, 200 ms, still at Off. |
| Functional completeness | 15 | 4 | 12 | Still no test for the bell's `homework_submitted` route (`navigation-reachability.test.mjs:267-269` checks only two dead routes). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | Grading at 390 with the 44 px tab is still not captured. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance | 5 | 4 | 4 | Unchanged: the shared class read pages through every session. |
| Design consistency | 5 | 5 | 5 | Unchanged. |

### Class page, in-lesson tools, materials: 87/100 (87.0; R9 87.4, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Live engagement is calm between lessons (`class-between-1280.png` y 270-387). Still:<br>• the Materials tab is an "empty inbox" icon, a three-line sentence naming seven pages, then the same seven pages as links in three unnamed rows (`class-materials-1280.png` y 553-871; N8);<br>• at 390 the active "Materials" tab sits under the strip's fade (`shell\teacher-class-390.png` y 576-602; N9). |
| Information hierarchy and usability | 15 | 5 | 15 | Title, Give points, Open attendance, one still line, then the tabs and Next lessons. |
| Animation and interaction (code) | 15 | 5 | 15 | The meter only animates while a lesson runs, instant at Off. The note badge fades once. The tab FLIP is 200 ms. |
| Functional completeness | 15 | 4 | 12 | R9 N3, N6 and N2's sentence are fixed. Left: the folded chips still colour children by "recency" and say "No activity yet this lesson" when no lesson runs. A child who took part earlier turns amber, while one who never did stays neutral (N5). |
| Navigation and discoverability | 10 | 4 | 8 | The menu still lights "Home" on a class page (`class-materials-1280.png` y 103). "Classes" is no longer a link home, but it reads as the current page (N3). |
| Responsive behaviour | 8 | 4 | 6.4 | 390 seen (`shell\teacher-class-390.png`): buttons full width, the HUD folds, the tabs scroll. But the active tab is faded (N9), and on a phone the toast still covers the tools tab for 4 s (R9 N5, offset not done). |
| Accessibility | 7 | 4 | 5.6 | Was 5. The crumb "Classes" is a `BreadcrumbPage`: `role="link" aria-disabled="true" aria-current="page"`, so this page has two "current page" crumbs (`AdminTopBar.tsx:141-149`, `ui/breadcrumb.tsx:50-54`; N3). |
| Performance | 5 | 5 | 5 | Was 4. A `ResizeObserver` on `<main>` and its first eight children, one measure per 400 ms at most (`ClassroomToolsLauncher.tsx:330-345`). |
| Design consistency | 5 | 4 | 4 | The names now match the menu. But the HUD draws Absent and Excused alike, faint and struck through, while the register draws Absent red and Excused neutral (N6). |

### Teacher navigation: 83/100 (83.0; R9 84, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Was 5.<br>• "Classes" is set in the same semibold ink as the current page, while the real link "Teacher" is soft (`class-materials-1280.png` y 30; N3).<br>• The section tab strip starts at x 256 while every line of the page under it starts at x 288 (`journal-class-note-1280.png` y 114-137 against y 212-305; N13). |
| Information hierarchy and usability | 15 | 4 | 12 | Still no "My classes": a class page lights "Home" (`class-between-1280.png` y 103). |
| Animation and interaction (code) | 15 | 5 | 15 | Was 4. The voice pill is still at Off and reduced motion (R9 N9 fixed). The sidebar's re-reveal sets `scrollTop` with no smooth scroll, for 1.5 s at most, and stops at the first wheel, touch or key (`Layout.tsx` effect at `:106-135`). The tab FLIP is within budget. |
| Functional completeness | 15 | 4 | 12 | `journal_collaboration` → `/teacher/journal` with no class (`NotificationBell.tsx:142-143`). Now logged as KNOWN_ISSUES A42: it needs a migration, so it is deferred with a reason. |
| Navigation and discoverability | 10 | 4 | 8 | "Classes" is no longer a link to the wrong page (better), but it names a level the teacher's menu does not have. The phone bar would say "Classes" too (`Layout.tsx:171-174`). |
| Responsive behaviour | 8 | 4 | 6.4 | Tab strips scroll at 390 with a fade, but the fade can sit over the active tab (N9). The phone title change is not shown by any capture (N12). |
| Accessibility | 7 | 4 | 5.6 | `aria-current` on the menu and 44 px entries, but two `aria-current="page"` in one breadcrumb (N3). |
| Performance | 5 | 4 | 4 | Pure matching. The sidebar's `ResizeObserver` lives 1.5 s per page change and is cleaned up. |
| Design consistency | 5 | 4 | 4 | The crumb and the phone bar name a "Classes" level; the menu has none. |

### Payroll page: 86/100 (86.0; R9 86, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The h1-sized "Figure unavailable" is fixed in code (`TeacherPayroll.tsx:418-422`), unseen. On screen, Lost Income is a warn-tinted card inside the statement card, and the most coloured thing on the statement is the money that is not pay (`payroll-unavailable-1280.png` x 305-792, y 727-791 inside x 289-808; N11). |
| Information hierarchy and usability | 15 | 5 | 15 | Amount Earned is the one large figure (y 611); the right column explains each line. |
| Animation and interaction (code) | 15 | 5 | 15 | Nothing animates. |
| Functional completeness | 15 | 4 | 12 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | Still never captured in its unavailable state, at any width. No preview month leaves Amount Earned unsent (N12). |
| Accessibility | 7 | 4 | 5.6 | The peeking tools tab is a 24 px target (x 1255-1280, y 828-884). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Title Case "Held Sessions", "Total Hours", "Amount Earned" where the app is in sentence case. "Sessions" here, "lessons" in the explanations beside them and everywhere else in the teacher's day (N11). |

## 4. R9 findings: state in R10

### R9's own findings

| R9 finding | State | Evidence |
|---|---|---|
| N1: a home link alone on its line at 1024, and at 390 with five links | **Not fixed; worse at 1024** | C6 put the links in a two-column grid below `xl` and spans an odd last link across both columns (`NowNext.tsx:161`). A short, left-aligned link spanning two columns looks exactly like one standing alone:<br>• `home-links-390.png` y 640: "Leaderboard" alone;<br>• `home-links-1024.png` y 683: "Leaderboard" alone, and the card is 431 px tall against R9's 387. Before C6, five links at 1024 wrapped as 3 + 2 with no orphan.<br>The suite asserts the class string, not the outcome (`teacher-pages-c1.test.mjs`, "no orphan"). New N2. |
| N2: "Each opens on this class" false; "Materials" names two places | **Mostly fixed** | The sentence is true, the menu's words are used, and the hero says "Resources" (`TeacherClassDetail.tsx:452-475`, `TeacherDashboard.tsx:189`; `class-materials-1280.png`, `home-links-1280.png` y 543). Left: the three "groups" carry no names, and the sentence lists the links again (N8). |
| N3: Next lessons ignores a failed or unfinished save | **Fixed in code, not seen** | `ClassLessonsBlock.tsx:97-103, 142, 148`. In `class-next-failed-1280.png` the open sheet (from x 608) covers everything right of "Register not marked" (x 440-603), where the badge would be (N12). |
| N4: the phone approval bar never sticks | **Fixed in code (lead)** | `Layout.tsx:671-675` (`overflow-x-clip`). The lead's commit reports it pinned at 390. No R10 teacher capture of the tab above it. |
| N5: the toast's bare time; the toast on the tools tab; the harness's raw sonner | **Partly** | Wording fixed (`AttendanceDrawer.tsx:368-372`, no-break space checked). Not done:<br>• the toaster's offset (`ui/sonner.tsx` unchanged; lead);<br>• the harnesses still mount sonner's raw `Toaster` (`c4tch.ts:24, 39`), so `class-next-failed-1280.png` shows sonner's skin, not the app's.<br>The same toaster now covers the failed footer (N1). |
| N6: Live engagement counts Excused; live dot and meter between lessons | **Fixed, seen** | `LiveEngagementHUD.tsx:46-49, 188, 230, 247-269`; `class-between-1280.png` y 270-387. Left: the folded chips (N5), and Excused drawn as Absent (N6). |
| N7: the Journal's class note above every tab; its button repeats the picker | **Half fixed** | The note is inside the Class tab (`TeacherJournalViewEnhanced.tsx:267`; `journal-class-note-1280.png` y 457-527). "Choose another class" still sits 90 px above the class picker it duplicates (y 492 against y 583-627; N10). |
| N8: the launcher's comment false; body-wide observer | **Fixed in code** | `ClassroomToolsLauncher.tsx:143-145, 330-345`. |
| N9: the voice session's daily reading and pill | **Fixed in code (voice session, `1c835205`)** | Quiet link, TA gate, pill still at Off and reduced motion. Left: in the phone and 1024 grid it takes a half cell (N2). |

### Older findings carried through R9

| Finding | State | Evidence |
|---|---|---|
| R8 N3: failed footer says "Not saved" three times | **Fixed, seen** | `class-next-failed-1280.png` y 735-780. The alert's new wording has its own problem (N4). |
| R8 N7: sonner's 400 ms toast with height | **Not fixed** | `ui/sonner.tsx` unchanged (lead, shell). |
| R7 N7: payroll "Figure unavailable" at h1 | **Fixed in code, not seen** | `TeacherPayroll.tsx:418-422`. `payroll-unavailable-1280.png` y 611 shows a real figure, 1.620.000 ₫ (N12). |
| R7 N9: wraps and orphans on the home | **Not fixed** | Folded into N2. |
| R6 Minor 7: crumb "Teacher › Classes" → home | **Fixed as a link; new defect** | `breadcrumbs.ts:31-34`. "Classes" is now rendered as a second current page (N3). |
| R6 Minor 15: device draft count | **Not fixed** | Unchanged. |
| R6 Major 2's bell test; `journal_collaboration` | **Not done; deferred with a reason** | `NotificationBell.tsx:142-143`; KNOWN_ISSUES A42 (needs `class_id` in the notification). No bell-route test for `homework_submitted`. |
| "My classes" in the menu | **Not done** | `class-materials-1280.png` y 103: "Home" lit on a class page. |
| Register at 375 × 812 coarse | **Not captured** | Sixth round. |
| Register focus after a `?session=` sheet | **Not fixed** | Unchanged. |

### Builders' and the lead's claims checked

| Claim | Holds? |
|---|---|
| C6-TCH: N1 "Fixed … so none stands alone at 390 or 1024" | **No.** `home-links-390.png` y 640, `home-links-1024.png` y 683. |
| C6-TCH: "Code-review run and suites passed" | **Not for the code as handed over.** At the branch head `8a7a9982`, `NowNext.tsx` had a JSX comment inside the parenthesised expression (`&& ( {/* … */} <p …`), which does not parse. The lead moved it in `c4a45165` "(it broke the type-check)". The regex suites pass on source that does not build. |
| C6-TCH: `c6-class-next-failed` shows the row's "Not saved" and "Open and try again" | **No.** The capture is taken with the sheet open over the row. |
| C6-TCH: "Payroll's unavailable figure: the existing `c1-teacher-payroll`" | **No.** None of that fixture's five months leaves Amount Earned unsent (`c1finpayrep.ts:19-24`); the capture shows 1.620.000 ₫. |
| C6-TCH: N7 "Fixed" | **Half.** The button that repeats the picker stays (N10). |
| C6-TCH: N5 "Partly" | **Accurate.** |
| C6-TCH risk: the daily reading's `whitespace-nowrap` "may exceed a half-width cell" | **It cannot overflow.** `TextLink` wraps its children in a `whitespace-normal` span (`TextLink.tsx:26`), so the `nowrap` on the `<a>` (`RollCallLessonAction.tsx:48`) does nothing. The link wraps onto two lines in a half cell instead (N2). |
| Lead (`6a6a5ab0`): the phone top bar names the level above a record | **Unproven on screen.** `shell\teacher-class-390.png` still shows "Sunflowers (Tue/Thu evening)" in the bar (y 17-47) and as the h1 (y 100-165), as R8's `c4-class-390.png` did. The fixture's id `cls-c1-sun` has 10 characters, and `endsInId` needs 16 or more (`Layout.tsx:171-174`). Real class ids are UUIDs and pass, so this is the fixture's fault, but the capture proves nothing (N12). |
| Lead (`e6aa6000`): "Classes" crumb plain text | **Yes, but** it renders as a `BreadcrumbPage`, a second current page (N3). |

**Tally:**
- R9's nine Minors: 4 fixed (N6 seen; N3, N4 and N8 in code only), 1 fixed by the voice session (N9), 3 partly or half (N2, N5, N7), 1 not fixed (N1, worse at 1024).
- Older items: 2 fixed (R8 N3 seen, R7 N7 in code only), 1 turned into a new defect (the crumb), 7 still open (R8 N7, R7 N9, R6 Minor 15, the bell, "My classes", the 375 capture, the register's focus).

## 5. New findings, most severe first

No Blockers. One Major.

**[Major] N1. When a register save fails, the error toast lies on the footer's Try again and on the failure's own sentence, and the failure is said twice.**
- **Evidence:**
  - `class-next-failed-1280.png`: the toast "The server did not answer in time. Nothing was saved." spans x 892-1248, y 797-868. Try again (x 1064-1255) shows only a 7 px dark strip above it (y 790-797). The red alert is cut at "At 02:08 the server said: The server d" (y 857, at x 892).
  - The cause is code, not the harness. `onError` always calls `toast.error` (`AttendanceDrawer.tsx:376`), while the sheet is still open and its own footer already says the same in a `role="alert"` (`:1296-1301`). The app's Toaster has sonner's default bottom-right place and no offset (`ui/sonner.tsx:18-33`; mounted at `App.tsx:155`), so it lands on a right-hand sheet's footer exactly as the harness shows.
  - On a phone, sonner's full-width toast sits 16 px above the bottom, over the alert and the lower part of the full-width Try again. Judged from sonner 1.7.4's defaults, not captured.
  - The success path already follows the right rule: toast only when nothing else on screen says it (`:367`, `confirm === "toast" || !mountedRef.current`). The failure path does not.
  - The register is a Radix modal, so the toast is probably click-through (body `pointer-events: none`, and sonner 1.7.4 sets none of its own). So the harm is that the button and the reason cannot be seen for about 4 s; the press itself is probably not blocked.
- **Why it matters:**
  - This is the moment the brief and the owner care most about: a failed register in class, on classroom Wi-Fi. The one recovery action and the reason are hidden while the teacher looks for them.
  - A screen reader hears the failure twice: `role="alert"`, then sonner's live region.
  - The focused button (Save, now "Try again") is mostly covered.
- **Fix:**
  - In `onError`, call `toast.error` only when the sheet is no longer mounted (`if (!mountedRef.current) toast.error(…)`), as `onSuccess` does. While the sheet is open, the footer's badge, sentence, alert and Try again are the whole answer.
  - Lead (shell): give the Toaster an `offset` (or a top position from `md`) so no toast can sit on a sheet's footer or on the tools tab. That also closes R9 N5's last part.
  - Recapture `c6-class-next-failed` at 390 and 1280 with the app's `@/components/ui/sonner` mounted in the harness.
- **Files:** `src/components/admin/class/AttendanceDrawer.tsx` (shared with admin; TCH edited it this round); `src/components/ui/sonner.tsx` (lead); `preview/visual-ux/screens/c4tch.ts`.

**[Minor] N2. R9 N1 is not fixed: the home's last link still stands alone at 390 and 1024, and at 1024 the card grew by 44 px.**
- **Evidence:**
  - `home-links-390.png` y 640, and `home-links-1024.png` y 683: "Leaderboard" alone on the third row.
  - Card heights: 414 px at 390 (R9 370) and 431 px at 1024 (R9 387).
  - `NowNext.tsx:161`: `grid-cols-2 … [&>a:last-child:nth-child(odd)]:col-span-2`. A short, left-aligned link spanning two columns is drawn exactly like one standing alone.
  - At 1024, R9's flex row would have wrapped five links as 3 + 2 with no orphan; the grid makes it 2 + 2 + 1. The test asserts the class string, not the outcome.
  - The voice session's daily reading joins the same grid as a sixth child (`:167`). On a phone it takes the right half cell beside Leaderboard. Its text "Daily voice reading · 3 of 7 done" wraps onto two lines there (about 230 px in a 137 px cell), very likely breaking as "Daily voice reading / · 3 of 7 done". From `xl` it is a long flex item that drops to a line of its own. Not captured (the made-up data has no Lark class).
- **Why it matters:**
  - The NOW card is the teacher's first screen and the home's bar is 95.
  - A stranded link reads as a leftover, and on a phone each row costs 44 px above "Needs you".
  - The claim and its test say this is solved.
- **Fix (TCH):**
  - Keep the count even. Show "Leaderboard" in place of "Resources" while the lesson runs (the class page's Materials tab and the menu keep Resources one tap away), so the hero always has four links: 2 × 2 below `xl`, one row from `xl`.
  - Put the daily reading on its own full-width line under the grid (`col-span-2`, or outside the `<p>`), with "· N of M done" kept on one line (`whitespace-nowrap` on an inner span, since `TextLink`'s own span overrides it on the `<a>`).
  - Replace the source-regex test with one that checks the links' count rule.
  - Recapture 390 / 768 / 1024 / 1280, before and during a lesson, plus a Lark lesson with the daily reading.
- **Files:** `src/pages/TeacherDashboard.tsx`, `src/components/teacher/day/NowNext.tsx` (TCH); `RollCallLessonAction.tsx` (voice session) only if the inner span needs it.

**[Minor] N3. The lead's crumb fix draws and announces "Classes" as a second current page.**
- **Evidence:**
  - `class-materials-1280.png` / `class-between-1280.png` y 30: "Teacher" is soft ink (a link), while "Classes" and "Sunflowers (Tue/Thu evening)" are both semibold ink, the leaf's style.
  - `AdminTopBar.tsx:141-149`: every crumb without an `href` that is not last falls into the `BreadcrumbPage` branch.
  - `ui/breadcrumb.tsx:50-54`: `BreadcrumbPage` is `role="link" aria-disabled="true" aria-current="page"`.
  - So a screen reader hears "Classes, link, dimmed, current page" before the class's own name, also announced as the current page.
- **Why it matters:** the crumb's one job is to say where you are, and now it names two places as "here", to the eye and to assistive tech. The R6 Minor 7 fix removed the wrong link but kept a wrong role.
- **Fix (lead):** render a middle crumb that has no `href` as a plain `<span className="text-hec-small text-hec-ink-soft">`, with no role and no `aria-current`. Keep `BreadcrumbPage` for `isLast` only. Add a case to the breadcrumbs or top bar suite: exactly one `aria-current` per trail.
- **File:** `src/components/AdminTopBar.tsx`.

**[Minor] N4. The failure line now says "the server said" for words the server never said.**
- **Evidence:**
  - C6 changed `AttendanceDrawer.tsx:1299` from "Not saved at HH:MM: <message>." to "At HH:MM the server said: <message>.".
  - The message is often not the server's:
    - a network failure or timeout reaches `functionRefusalText` with no body and returns the app's fallback, giving "the server said: Failed to save attendance." (`moneyGuard.ts:212-231`; the call in the save's `mutationFn`);
    - a cancelled lesson's check is thrown in the browser before any request: "the server said: Cancelled lessons must remain Excused." (the `throw` at the top of the same `mutationFn`).
  - The made-up timeout reads "At 02:08 the server said: The server did not answer in time", which contradicts itself (`class-next-failed-1280.png` y 857).
- **Why it matters:** the most common classroom failure is the network, where no server spoke. The line should help the teacher decide between "try again" and "ask the office", and it now points at the wrong party.
- **Fix:** "At 02:08 this did not save: <message>." Or say "the server said" only when `functionRefusalText` actually read a body, by returning `{ text, fromServer }`.
- **File:** `src/components/admin/class/AttendanceDrawer.tsx` (TCH this round).

**[Minor] N5. Live engagement's chips still judge engagement when no lesson is running.**
- **Evidence:**
  - C6 gated the dot, the sentence and the meter on `running` (`LiveEngagementHUD.tsx:230, 247-269`), but not the chips (`:273-298`).
  - Between lessons, "Show the children (16)" (seen folded in `class-between-1280.png` y 308) opens chips coloured by minutes since each child's last point today:
    - a child who earned points in the morning lesson is "cold", an amber warn tint (`:295`);
    - a child who earned none is a neutral "none" chip with the hint "No activity yet this lesson" (`:285`), when there is no lesson.
  - Not captured open.
  - Code note, harmless in school hours: the read takes `today` as the UTC date (`:74`) and `running` from the device clock (`:112-114`), while Next lessons on the same page uses the school's `todayKey()`.
- **Why it matters:**
  - After a lesson, the children who took part are the ones painted as a warning: the inverse of the truth.
  - It is the same "figure with no lesson behind it" that R9 N6 removed from the meter.
- **Fix:**
  - When `!running`, draw every chip neutral, with no recency dot.
  - Give the hint "Points today: N" (or "Absent today" / "Excused today" from the last lesson's register).
  - Use `todayKey()` for the date.
- **File:** `src/components/teacher/LiveEngagementHUD.tsx` (TCH).

**[Minor] N6. Excused is now drawn exactly like Absent in Live engagement: faint, on a sunken chip, struck through.**
- **Evidence:**
  - `LiveEngagementHUD.tsx:276`: `isAbsent = att === "absent" || att === "excused"`. Both get `recency === "absent"`, which is `bg-hec-sunken text-hec-ink-faint line-through` (`:298`).
  - The word differs ("Excused" / "Absent", `:313`). The `no-underline` on that word does not undo the parent's `line-through`, because text decoration propagates to inline children, so the word is struck through too.
  - The register draws Absent red with its × and Excused neutral (`r8\c4-register-failed-390.png` y 486-527).
- **Why it matters:**
  - The house rule is "Absent stays red with its word". Here Absent is grey, and the one difference the owner's rules care about (excused or not) is carried by a word inside a crossed-out chip.
  - A child's crossed-out name on the class's live panel is a poor signal on a screen a class may see.
- **Fix:**
  - Absent: the register's danger tone and the × icon, no strike.
  - Excused: neutral with the ⊖ icon and its word, no strike.
  - Both keep the word.
- **File:** `src/components/teacher/LiveEngagementHUD.tsx` (TCH).

**[Minor] N7. The register's header now has three cards in a two-column grid, so "Lesson deck" sits alone on a second row from `sm` up.**
- **Evidence:**
  - `class-next-failed-1280.png`: "Lesson report" and "Who's speaking" share y 97-167; "Lesson deck" is alone at y 176-246 with the right half empty, and the list starts 80 px lower.
  - `AttendanceDrawer.tsx:905`: `sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]` in a sheet about 620 px wide holds two.
  - The comment above still says "The lesson's two other places" (`:901`).
  - The third card is another session's (`892f69f9`); R9 judged it from code only.
- **Why it matters:** the register is a repeated task on a laptop in class. An orphan card pushes the children's rows down and reads as unfinished.
- **Fix:**
  - Fit three: `minmax(11.5rem,1fr)`. At about 620 px that is three across, with each caption on two lines.
  - Or make the three one row of compact outline buttons from `sm` too, captions sr-only.
  - Update the comment, and capture at 375 × 812, 768 and 1280.
- **File:** `src/components/admin/class/AttendanceDrawer.tsx` (shared: the lead decides who edits).

**[Minor] N8. The Materials tab lists the same seven pages twice and still wears an "empty" face; its three groups have no names.**
- **Evidence (`class-materials-1280.png`):**
  - an inbox icon (y 553-600), the empty state's glyph;
  - the title "Open this class's materials" (y 628);
  - a three-line sentence naming Lesson decks, the class book, Assignments, Resources, the Journal, Smart upload and the Vocabulary audit (y 657-711);
  - the same seven as links, plus Language support, in three centred rows of 3, 2 and 3 (y 767-871).
  - The rows carry no labels, so the grouping C6-TCH describes ("teach / homework and notes / files") is invisible. They read as one wrapped row.
  - `TeacherClassDetail.tsx:453-475`.
- **Why it matters:** it is a hub that looks empty, with its content said twice. R9 asked for named groups.
- **Fix:**
  - Keep `EmptyState` out of it. Use three short labelled lists under small caption headings ("Teach", "Homework and notes", "Files"), left-aligned like the rest of the class page.
  - Cut the sentence to one clause: "Each opens on this class, except Language support, where you choose the class."
- **File:** `src/pages/TeacherClassDetail.tsx` (TCH).

**[Minor] N9. On a phone the class page's active tab can sit under the strip's fade, so the selected tab looks dimmer than the others.**
- **Evidence:**
  - `shell\teacher-class-390.png` y 576-602: "Materials" is selected, but its text is paler than "Calendar", "Roster" and "Board", and its underline fades out from x 352 to x 415.
  - The mask is `linear-gradient(to_right,black_80%,transparent)` while there is more to the right (`TeacherClassDetail.tsx:380`, `tabsMore` at `:65-78`).
  - `UnderlineTabs`' reveal brings the active tab inside the strip's box (`UnderlineTabs.tsx:89-96`), but not clear of the last 20 % that the fade covers.
- **Why it matters:** the selected tab is the one a phone user needs to see. Here it reads as the least selected.
- **Fix:**
  - Reveal the active tab with a right margin equal to the fade (a `revealMargin` prop on `UnderlineTabs`), so it scrolls past the fade.
  - Or use a fixed 32 px mask that stops before the active tab.
- **Files:** `src/components/aurelia/UnderlineTabs.tsx` (lead), `src/pages/TeacherClassDetail.tsx`.

**[Minor] N10. The Journal's "Choose another class" still repeats the class picker under it (R9 N7's second half).**
- **Evidence:**
  - `journal-class-note-1280.png`: "Showing Flyers Comets only. · Choose another class" at y 457-527.
  - The Class picker at y 583-627 already shows "Flyers Comets".
  - The button resets the picker to empty (`TeacherJournalViewEnhanced.tsx:267-277`).
- **Why it matters:** two controls for one act, a screen apart. The note's filter icon and tinted box suggest a filter you must clear, when the picker is the filter.
- **Fix:**
  - Drop the note's button and let the note say where the class came from ("From the lesson link: Flyers Comets").
  - Or drop the note, since the picker shows the class.
- **File:** `src/components/teacher/TeacherJournalViewEnhanced.tsx` (TCH).

**[Minor] N11. Payroll's statement puts the money that is not pay in a warn-tinted card inside the card, and its labels use Title Case and "Sessions".**
- **Evidence (`payroll-unavailable-1280.png`):**
  - Lost Income is an orange-tinted box with a down-trend icon (x 305-792, y 727-791) inside the statement card (x 289-808, y 481-877): a card inside a card, and the most coloured block on the page is money the teacher was not paid;
  - "Held Sessions", "Total Hours", "Amount Earned", "Projected Total", "Lost Income" in Title Case, repeated in the right column (y 461-748);
  - the explanations say "lessons", as does the teacher's whole day ("5 lessons today", "Next lessons").
  - Pre-existing; not raised by R9.
- **Why it matters:**
  - Hierarchy: Amount Earned should be the statement's one emphasis.
  - Consistency: sentence case and one word for a lesson everywhere a teacher reads.
- **Fix:**
  - Lost Income as a plain row under a hairline, ink-soft, with its caption. No tint, no nested border.
  - Sentence case and "lessons": "Lessons held", "Hours", "Earned", "Projected for the month", "Lost income".
  - Keep the CSV's column names if they are shared.
- **File:** `src/pages/TeacherPayroll.tsx` (TCH).

**[Minor] N12. Three of the eight R10 captures do not show the state they are named for, so three fixes are unseen.**
- **Evidence:**
  - `class-next-failed-1280.png` is taken with the sheet open over the Next lessons row's badge and link: the state R9 N3 is about.
  - `payroll-unavailable-1280.png` shows 1.620.000 ₫. No month of `c1-teacher-payroll` leaves Amount Earned unsent (`c1finpayrep.ts:19-24`).
  - `shell\teacher-class-390.png`: the made-up class id `cls-c1-sun` is shorter than `endsInId`'s 16 characters (`Layout.tsx:171-172`), so the bar shows the name and not "Classes".
  - The harnesses still mount sonner's raw Toaster (`c4tch.ts:24, 39`; `c5adm.ts:28, 127`) and hold the toast forever. That is how N1 was seen, but in sonner's skin.
- **Why it matters:** a fix that cannot be seen is a claim. Two of these sit on screens whose bars are 90 and 95.
- **Fix (lead, preview):**
  - `c6-class-next-failed`: after the failed save, close the sheet keeping the marks, then capture the row.
  - Add a payroll month whose `calculate-payroll` row omits `totalAmountActual`.
  - Give the fixtures' class ids UUID shape.
  - Mount `@/components/ui/sonner` in `c4tch.ts` and `c5adm.ts`.
- **Files:** `preview/visual-ux/screens/c6tch.ts`, `c4tch.ts`, `c5adm.ts`, `c1finpayrep.ts`, the fixture ids.

**[Minor] N13. The teacher's section tab strip starts 32 px left of the page it belongs to.**
- **Evidence:**
  - `journal-class-note-1280.png`: the section strip ("Journal · Lesson reports · Lesson monitor · Exam reports · Level defence") and its hairline start at x 256.
  - The page under it (eyebrow, h1, lead, the page's own tabs, the note, the picker) starts at x 288; the top bar's crumb starts at x 248.
  - The same in R9's `journal-1280.png`. Pre-existing, not raised before.
- **Why it matters:** three left edges in the first 300 px, on every page of a multi-page teacher section.
- **Fix (lead, shell):** render `SectionTabs` inside the page's content column (the same container and padding as `Page`), or give both one inset.
- **File:** `src/components/Layout.tsx` (`SectionTabs` placement) or `Page`.

## 6. What is genuinely good and must not be lost

- **The failed register footer is finally right in words:** one "Not saved" badge, the tally, "Your marks are still here. Try again sends them again.", one primary (`class-next-failed-1280.png` y 735-780). Only the toast on top of it (N1) and the alert's source (N4) are left.
- **Live engagement between lessons is honest and quiet:** a grey dot, no meter, no "0 of 16", one sentence. During a lesson it counts only children marked Present or Late, and says "No child is marked here yet." rather than a zero.
- **Next lessons now tells the same story as the home and the attendance page** about a save on this device, by reading the same note with the same "can still save" rule. No second rule was written.
- **One word per place:** "Resources" on the home opens Resources; the Materials tab uses the menu's names and no longer promises what one link does not do.
- **The daily reading is a quiet link, hidden from a teaching assistant twice over, and the voice pill stands still at Off and under reduced motion** (voice session).
- **The tab underline left framer-motion without losing its manners:** a 200 ms transform FLIP that stands still at Off, never replays on re-render, and measures in the strip's own coordinates so a scroll is not a move.
- **The tools tab no longer watches the whole document.**
- **Money:** nothing animates, and the unavailable figure is words at body size, never a zero.

## 7. What I could not judge and why

- **Motion:** from code only (reduced motion is forced in the captures).
- **R9 N3's badge on Next lessons:** the capture keeps the sheet open over it (N12).
- **The payroll page's unavailable Amount Earned:** no preview state produces it (N12).
- **The phone top bar's new rule:** the fixture id is too short for `endsInId` (N12). In production a teacher's class page would read "Classes" in the bar.
- **The register's failure at 390 with the app's toast**, and the register at 375 × 812 coarse.
- **The daily reading in the NOW card's grid** (no Lark class in the made-up data).
- **The tools tab above the now-pinned lesson report bar:** the lead reports the bar pinned at 390; no R10 teacher capture.
- **Whether the new `ResizeObserver` misses a late control:** it watches `<main>` and the first eight children present when the route changed. A lazily loaded page that swaps in at an identical height would not trigger a measure until scroll or the 1.6 s timers. Unlikely in practice, not testable without running it.
- **Dark mode:** no R10 dark capture.
- **Not captured:** the home at 768, the TA home, the attendance page and grading at 390 with the 44 px tab, Resources and Journal at 390, the class page's Materials links at 390.

## 8. What would raise each score to its bar

- **Home (95, now 93.0):**
  - N2 plus captures at 390 / 768 / 1024 before and during a lesson (craft 5, responsive 5): 98.6;
  - a keyboard walk (accessibility 5): 100.
- **Attendance page (95, now 91):** as in R9:
  - recapture the draft row and settle the double green badge (craft 5);
  - the device count checked against the server (functional 5);
  - a keyboard walk (navigation 5).

  That gives about 100.
- **Register (95, now 85.0):**
  - N1 (hierarchy 5, accessibility 5): 89.4;
  - N4 (functional 5): 92.4;
  - N7 with the toast clear of the footer (craft 5): 96.4;
  - the 375 × 812 coarse capture, including the failed state (responsive 5): 98;
  - focus returned after a `?session=` sheet closes (navigation 5): 100.
- **Grading (90, now 87.4):**
  - the bell-route test and the video heading outside the leaving card (functional 5);
  - a 390 capture with the 44 px tab (responsive 5).

  That gives about 92.
- **Class page and tools (90, now 87.0):**
  - N5 (functional 5): 90.0, the bar;
  - N3 (accessibility 5): 91.4;
  - N6 (consistency 5): 92.4;
  - N8 and N9 (craft 5): 96.4;
  - "My classes" lit (navigation 5): 98.4.
- **Navigation (90, now 83.0):**
  - "My classes" lit on a class page (hierarchy 5, discoverability 5): 88;
  - N3 and N13 (craft 5): 92;
  - A42 done with a bell test (functional 5): 95.
- **Payroll (90, now 86.0):** N11 plus captures of the unavailable state at 375 and 1280 (craft 5, consistency 5, responsive 5): 92.6.
