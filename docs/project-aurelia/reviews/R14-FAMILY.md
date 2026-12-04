# R14-FAMILY: independent review of the family portal after C10 FAM

Reviewer: independent, read-only; built none of this and wrote none of the earlier reviews. Code read at HEAD `f20ac6f3` (main; deployed as Cloudflare deployment `c59d6481`, not opened: the review is from the repo and the preview frames). Round read from `git log --first-parent d038e267..f20ac6f3`: the family merge `5df21cbc` (`aurelia/c10-fam`: `useAgeBand.tsx`, `LookChoice.tsx`, `copy/family.ts`, `copy/familyTuition.ts`, `HomeworkView.tsx`, `HomeworkCard.tsx`, `StudentJournal.tsx`, `StudentVideos.tsx`, `VideoProgressCard.tsx`, `ClassVideoWall.tsx`, `StudentClassGallery.tsx`, `ClassWorkGallery.tsx`, `StudentResources.tsx`, `StudentAssignments.tsx`, `StudentDashboard.tsx`, `useRememberedChildShown.ts`, `ChildPortrait.tsx`, `FamilyDashboard.tsx`, `Tuition.tsx`, `TuitionCopy.tsx`, preview `c7fam.ts`, `family-child-switch.test.mjs`, new `family-week-sentence.test.mjs`), the lead's `7fbfc57a` (`ProfilePicker.tsx`, `run.mjs` line 309, PREVIEW_SCREENS) and `f20ac6f3` (`ChildPortrait.tsx`: `onIntent` and `onOpenHomework` destructured), and `f7081d63` (dialogs on `overlay` 280 ms, the MOTION_SYSTEM toast row). Also read because the new paths run through them: `JournalList.tsx`, `JournalEditor.tsx`, the journal RLS (`supabase/migrations/20251101045236_...sql`), `is_family_student` (`20261113130000`), `get_video_progress` (`20261117160100`), `HomeworkDetailDialog.tsx`, `ProfileSwitcher.tsx`, `aurelia/EmptyState.tsx`, `walls/Emoji.tsx`, `familyDates.ts`, `SiblingLinks.tsx`, `public/service-worker.js`, `docs/DESIGN_SYSTEM.md` s.16, `DESIGN_CONTRACT.md`, `MOTION_SYSTEM.md`. `status/C10-FAM.md` checked claim by claim (section 3). Nothing was run except a pixel reader of my own over the PNGs (scratchpad, read-only, pure-Python PNG decode) and `git log` / `diff` / `show` / `reflog`.

**Motion judged from code, not seen.**

## What the R14 screenshots can and cannot show

All 25 frames in `r14/family` were opened; none carries the capture's red band (`data-preview-error`). Made-up data, reduced motion forced; 390 = phone frame x 65-455 in a 520 px image. The home frames (`home-*`, 13:39-13:40) were taken after `f20ac6f3` (13:38); the rest (13:14-13:17) before it, which only matters for the home.

- New and useful: the home at 1280 in light and dark (first time); the portrait's "To do at home" box whole in light and dark; Homework, Journal, Videos (light and dark), Class gallery and Resources **with a child shown** (first time; R13 could not judge any of them); the mid-visit failure now showing its state (`homework-current-one-failnow-390` header line y 60-123, `-1280` y 12-100); the picker after the lead's lines at 390 and 1280; Tuition's no-lessons title at 390 and 1280, and a departed child's month (`tuition-link-left-nobill-390`).
- Proves by design rather than by look: `homework-current-two-remember-kid-left-picker-1-390` is byte-identical to `homework-current-two-picker-1-390` (md5 `0422a3fc...` both). The fixture now plants "Review quiz: last class" for the departed child and sets `data-preview-error` if his homework is ever asked for (`c7fam.ts:56-59`, `:179-184`); no red band, so the frame does prove "never his homework" this time.
- Does not show what the builder says it shows: `home-1280` was listed for the Homework row ("What Khôi has due and has handed in"); the row is below the fold (the frame ends at the "Homework, reports and tuition" heading, y 844-882) and the child shown is Châu, so the row would name Châu. The Homework row and the reports row are in no frame.
- Not seen: late homework ("Still to do"); Homework's done tab; the homework dialog behind "Open"; Journal with entries or any journal tab but Personal; the Videos class wall (below the fold); the gallery or Videos empty; any More page in dark except Videos; any pending state; the picker in dark; the reports list or a report; Tuition's date column; the More sheet; toasts.

## 1. Verdict

| Interface | R12 | R13 | R14 | Bar | Result |
|---|---|---|---|---|---|
| Family home (`FamilyDashboard.tsx`) | 84.0 | 88.0 | **94.0** | 95 | NEEDS REFINEMENT (floor met) |
| The child's learning portrait (`ChildPortrait.tsx`, `AttendanceStrip.tsx`, PeriodPicker) | 89.0 | 89.0 | **89.0** | 95 | NEEDS REFINEMENT (floor met) |
| Family tuition statement (`Tuition.tsx` `ChildTuition` and its parts) | 92.0 | 92.0 | **92.0** | 90 | **PASS** (floor met) |
| Class reports and the sibling switch (`StudentLessonReports.tsx`) | 92.4 | 92.4 | **92.4** | 90 | **PASS** (floor met; untouched this round, no frame) |
| Family navigation (bar and row, switcher, picker, header, Install; the bar's and the More sheet's destinations) | 85.0 | 93.0 | **86.4** | 90 | NEEDS REFINEMENT (floor met) |

C10 did most of what R13 asked, and most of it is seen. The picker opens with nothing ringed and its way out is a real button (seen at 390 and 1280). The mid-visit failure frame finally shows its state. Tuition's no-lessons title keeps "December 2026" and "tháng 12/2026" whole, the Vietnamese in the sans (seen). The portrait's "To do at home" box holds in dark (seen). The gallery's Vietnamese has one "của" (seen). Homework and the Schedule decide by the one tested `view`. The home has a behavioural `weekSentence` suite, a Homework row that carries the child, and no reports fetch on every visit (code). That takes the home from 88.0 to 94.0.

The navigation score falls because the frames reach, for the first time, the More pages with a child shown, and what is there is not finished; one part of it is new and untrue. **Major 1:** C10 renamed the journal "Khôi's journal" and described it as "Notes your child keeps, and the journals written with the teacher and the class", but two of its three tabs are not filtered by Khôi (the Personal tab is the signed-in login's own notes by RLS, the Class tab every class the login can see), and its one filled button writes as the parent with no child attached, so a note "in Khôi's journal" appears under Châu's too. The rest are Minors: English-only and child-voiced remnants on Journal, Videos and Resources (seen); emoji in the parent's Videos headings, sitting on the Vietnamese line (seen); Resources saying "empty" three times (seen); the home's week sentence breaking "Wed / 2 Dec." at 1280 (seen); the reports row waiting silently up to 1.5 s and able to navigate after the parent has left (code); the header's failure line splitting "Try / again" at 1280 (seen).

## 2. Scores

### (1) Family home (`pages/FamilyDashboard.tsx`; with nobody studying now: `useEmptyRoster.ts`, `AllLeftStates.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Seen at 1280 at last, light and dark (`home-1280`, `home-theme-dark-1280`): header two lines (border y 68, measured), greeting y 186, child tabs y 237-277, the band y 303-491 with its brass line, then the 8/4 split. The band's date break (Minor 4) is the portrait's (its `ThisWeek`), counted there. |
| Information hierarchy and usability | 15 | 4 | 12 | Carried: no next lesson. Now an owner's decision (a new read; my judgment in section 4). |
| Animation and interaction (from code) | 15 | 4 | 12 | Unchanged; R12 and R13 named no path to 5 and I found none. The reports row's new wait is the portrait's (Minor 5). |
| Functional completeness | 15 | 5 | 15 | Was 4. `family-week-sentence.test.mjs`: 13 behavioural cases on the bundled module (not text matching), in `run.mjs:309`. At HEAD the home renders; the merge `5df21cbc` threw at render (section 3) and never reached main (`git reflog origin/main`: `d038e267`, then another session's `c40b8b10`, which does not contain `5df21cbc`, then `f20ac6f3`). |
| Navigation and discoverability | 10 | 5 | 10 | Was 4. The Homework row names the child and selects him through the app's one setter as it opens (`ChildPortrait.tsx:535-542`, `FamilyDashboard.tsx:646`). Code only: the row is in no frame. |
| Responsive behaviour | 8 | 5 | 8 | `home-practice-390`: box x 81-439, bar 82 px; Install 44 px. |
| Accessibility | 7 | 5 | 7 | Unchanged; the reports row's prefetch also runs on focus (`:257`), so keyboard users get it too. |
| Performance (from code) | 5 | 5 | 5 | Was 4. No import on mount; on intent only (`ChildPortrait.tsx:87-97`, `:547-549`). |
| Design consistency | 5 | 5 | 5 | Unchanged. |
| **Total** | | | **94.0** | Bar 95: not met by 1 point. Floor met. |

### (2) The child's learning portrait

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | R13's reason fixed and seen: the box is a card with its edge in dark (`home-practice-theme-dark-390` y 160-277: fill (17,26,44) on paper (10,17,30), 1.09:1, carried by its 1 px edge (36,45,66) and the brass rule x 81-82), and a white card on linen in light. Not 5, new and seen: the band's week sentence breaks its date, "...attended the lesson on Wed / 2 Dec." (`home-1280` x 808-1176 y 372-412, same in dark): Minor 4, the fault the round just fixed in Tuition. |
| Information hierarchy and usability | 15 | 4 | 12 | No next lesson (carried, owner's decision). |
| Animation and interaction (from code) | 15 | 4 | 12 | Was 5. The class reports row now waits for its code before the carry, up to 1.5 s, with no pressed or pending state, and its timer is never cleared, so a parent who taps again elsewhere can be taken to the reports afterwards (`ChildPortrait.tsx:550-566`): Minor 5. `Welcome` once a day unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | Was 4: the Homework row carries the child (code). |
| Responsive behaviour | 8 | 5 | 8 | Box and attendance at 390, light and dark. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance (from code) | 5 | 5 | 5 | Was 4: reports code on intent. |
| Design consistency | 5 | 4 | 4 | Carried: eyebrow outside `Section` (`Part`), the points picker's English month list (lead / leaderboard owner). |
| **Total** | | | **89.0** | Bar 95: not met. Same total as R13 for different reasons: three gains (box, row, chunk), two new faults (date break, the reports row's wait). |

### (3) Family tuition statement (`Tuition.tsx` `ChildTuition`, `ChildPageStates.tsx`, `SiblingLinks.tsx`, `tuition/*`, `AllLeftStates.tsx`)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | R13 Minor 4 fixed and seen: "No lessons in December 2026, / so there is no bill" and "Không có buổi học nào trong / tháng 12/2026, nên không có hóa đơn" in the sans (`tuition-bill-none-390` y 538-628); one line each at 1280 (y 746-790); `tháng 08/2026` whole on a departed child's month. Not 5: with a third (departed) child the sibling row wraps and only the second row sits on the rule (`tuition-link-left-nobill-390` row 1 y 160-205 has no baseline, the rule at y 270 under "Lê Gia Huy"; `SiblingLinks.tsx:53` puts the hairline on the whole `ul`); the date column still not seen. |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (from code) | 15 | 5 | 15 | Unchanged; no figure animates. |
| Functional completeness | 15 | 5 | 15 | Unchanged; the round touched titles only (`Tuition.tsx:350-352`, `:526`, `:586`, `:621-623`), no read. |
| Navigation and discoverability | 10 | 5 | 10 | Tuition active in the row at 1280, More on the bar at 390. |
| Responsive behaviour | 8 | 4 | 6.4 | Carried, seen again: the assistant (x 392-440 y 698-746) on the "Children who have left" rule (y 729) in `tuition-bill-none-390`. |
| Accessibility | 7 | 4 | 5.6 | Carried: the tab title is the same for every child. |
| Performance (from code) | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | The no-lessons title now sets its Vietnamese like every other family title. |
| **Total** | | | **92.0** | Bar 90: **met**. Floor met. |

### (4) Class reports and the sibling switch (`pages/StudentLessonReports.tsx`)

Untouched this round (`git diff d038e267..f20ac6f3 -- src/pages/StudentLessonReports.tsx` is empty) and not re-shot. Scores carried from R13 row by row: Visual 5, Hierarchy 5, Animation 5, Functional 4 (R11 Minor 1, the owner's decision on a departed child's reports, still pending), Navigation 4, Responsive 4, Accessibility 5, Performance 4, Consistency 5. **92.4**, bar 90 **met**. The only change reaching it is how the home opens it (on-demand code, Minor 5), counted on the portrait.

### (5) Family navigation (`FamilyNav.tsx`, `ProfileSwitcher.tsx`, `ProfilePicker.tsx`, `Layout.tsx` family branch, `familyTitle.ts`, `PWAInstallButton.tsx`; the bar's and the More sheet's destinations as reached from it)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Was 5. The shell holds (picker, header, bar), but the destinations now seen with a child shown are not finished: emoji in the parent's Videos headings, set on the Vietnamese line (`videos-current-one-390` "Speaking journey" y 307, the camera at x 100-118 beside "Hành trình nói" y 332; Minor 2); Resources' empty state as a two-sentence serif title with an English default sentence under it (`resources-current-one-390` y 485-614; Minor 3); and the header's failure line at 1280 splitting "Try / again" and growing the header from 68 to 113 px (measured; Minor 6). |
| Information hierarchy and usability | 15 | 4 | 12 | R13's two reasons: the picker's ring fixed and seen; the child's voice mostly fixed and seen (Homework's empty state, Journal's and Videos' titles and lines). Not 5: Journal puts "Collaborate", a write as the parent, as the page's one filled action over lists that are not the named child's (Major 1); English-only lines remain (Minor 1). |
| Animation and interaction (from code) | 15 | 5 | 15 | The picker now enters on `overlay` 280 ms (`tailwind.config.ts:366`, `f7081d63`); its way out uses `duration-hec-hover`. The MOTION_SYSTEM toast row exists (`MOTION_SYSTEM.md:83`). Focus opens on the title (`ProfilePicker.tsx:159-166`). |
| Functional completeness | 15 | 4 | 12 | Was 5. R13's sentence, "every family destination now either names its child or says why it does not", is no longer true: Journal names Khôi over a Personal tab that is the login's own notes and a Class tab not filtered by him (`StudentJournal.tsx:119-145`; RLS `20251101045236_...sql:12-17`, `:34-48`); Major 1. |
| Navigation and discoverability | 10 | 5 | 10 | Was 4. The way out is a bordered button with an arrow under a hairline, full width on a phone (`homework-current-two-picker-1-390` y 562-624, `-1280` x 441-678 y 590-652; `ProfilePicker.tsx:218-231`). |
| Responsive behaviour | 8 | 4 | 6.4 | Was 5. The assistant covers the end of "came up 2×" on Videos (`videos-current-one-390` chip x 314-410 y 692-720, assistant x 392-440 y 698-746), the same overlap Tuition has; Install still 44 px (y 8-51). |
| Accessibility | 7 | 5 | 7 | Picker focus on the title (`tabIndex={-1}`, `outline-none`), Tab to the first child; Escape leaves. |
| Performance (from code) | 5 | 4 | 4 | Carried: up to four `useFamilyRoster` instances rewriting the confirmed roster on each live answer. |
| Design consistency | 5 | 4 | 4 | R13's "one route, two names" fixed ("Khôi's videos", the menu's "Videos" without a name). Carried: four child-control designs. New: four date forms across the family's pages ("Wed 2 Dec / T4 02/12" on the home, "Due Sun 27 Dec / Hạn nộp 27/12" on Homework, "Thu 3 Dec" English only on Videos, "2 Dec 2026" on the gallery). |
| **Total** | | | **86.4** | Bar 90: **not met** (93.0 -> 86.4). Floor met. |

## 3. R13 findings: status, and the status file checked

| R13 finding | State | Evidence |
|---|---|---|
| **Minor 1** With a child shown, Homework and the More pages speak to the child | **Partly fixed**, mostly seen | Fixed and seen: Homework's title with its Vietnamese in the sans, no sentence over an empty list, "When a teacher sets homework, it appears here. / Khi thầy cô giao bài tập, bài sẽ hiện ở đây." (`homework-current-one-390` y 76-386, dark too); the failnow frame's sentence, tabs, section, badge, date and "Open / Mở" in both languages (`homework-current-one-failnow-390` y 230-673); "Khôi's journal", "About your child / Về con"; "Khôi's videos", "Speaking journey", "3 videos checked by a teacher", the trend line, "Things to practise" in both languages; "Class gallery / Góc của lớp" (never "Our class wall"); "Khôi's resources". The mechanism (`viBeneath || role === "family"`, `useAgeBand.tsx:175`) is right and one line. Not fixed: strings that are not `Bi` / `useCopy` stay English and some stay the child's: Journal's empty state "No journal entries yet / Entries you write here are listed newest first." (`journal-current-one-390` y 558-598; `JournalList.tsx:197-198`); Videos' grade labels "Great job / Good try / Keep trying", dates "Thu 3 Dec", "came up 2×" (`videos-current-one-390` y 520-620, y 706; `VideoProgressCard.tsx:29-36`, `:102-103`, `:119`); Resources' "When there is something to show, it will appear here." (y 600-614). New Minor 1. |
| **Minor 2** The picker's first child ringed; its way out a caption | **Fixed and seen** | No ring on either card at 390 or 1280 (R13's 1280 frame had the double brass ring on "Lê Bảo Châu"); the way out is a bordered button with `ArrowLeft` under a hairline (lead's lines, `7fbfc57a`). |
| **Minor 3** The portrait's class-note box vanishes in dark | **Fixed and seen** | `ChildPortrait.tsx:459` `border border-l-2 border-hec-line border-l-hec-brass bg-hec-surface`, tokens only; measured above. |
| **Minor 4** Tuition: "December / 2026" and the serif Vietnamese | **Fixed and seen** | `Tuition.tsx:350-352` (`monthTitle` with U+00A0), `familyTuition.ts` `tháng {month}` in four titles, `TuitionBi viClassName` (`TuitionCopy.tsx:14`, `:27`, `:49`). Seen at 390 and 1280. |
| **Minor 5** Homework and the Schedule decide by their own copy | **Fixed** (code) | `StudentAssignments.tsx:64`, `:78`, `:80` now `view === "child" / "wait" / "family"`; `StudentDashboard.tsx` `view === "own"` for the demo, `view !== "wait"`, `view === "family"`. The left-owing frames for Homework and the Schedule are unchanged from R13 (same rows, compared side by side). |
| Minor 5, the Install floor | **Not changed** | `PWAInstallButton.tsx:96` still 26 px content; measured 44 px in every frame (y 8-51). Holds while Chrome keeps the box as it is. |
| Minor 5, MOTION_SYSTEM toast row | **Fixed** | `MOTION_SYSTEM.md:83` (lead, `f7081d63`). |
| Minor 5, the double "của" | **Fixed and seen** | `gallery-left-owing-remember-kid-left-390` y 497-519: "bài làm chung trong lớp của các con" (one "của"). |
| Minor 5, the two fixtures | **Fixed and seen** | failnow shows the header line and the title together, with a self-check (`c7fam.ts:205-255`); the departed child's quiz is planted and asking for it fails the frame (`:179-184`). |
| Carried: `weekSentence` test | **Fixed** | `scripts/pgtest/family-week-sentence.test.mjs`, 13 `check(` cases, bundled and run, `run.mjs:309`. |
| Carried: Homework row without the child | **Fixed in code, not seen** | `ChildPortrait.tsx:535-542`, `FamilyDashboard.tsx:643-647`. |
| Carried: reports chunk on every home visit | **Fixed in code**, with a new cost | `ChildPortrait.tsx:87-97`, `:543-566`; see Minor 5. |
| Carried: next lesson; R11 Minor 1 (a departed child's reports); four child-control designs; eyebrow slot and month list; per-child tab titles; assistant over content | Open | Next lesson and R11 Minor 1 are the owner's; the assistant now also covers Videos' chip. |

The status file checks out against the code, with these corrections:
1. Section 4, "every named suite pass": true, and the merged home threw at render. `PageRow` used `onIntent` and `ChildPortrait` used `onOpenHomework` without destructuring either (`f20ac6f3`: TS2304 x4, found by the lead's full run). The new portrait checks are text-presence checks (`family-child-switch.test.mjs:1148-1156`: `portrait.includes("onPointerEnter={onIntent}")`), so they passed on code that could not draw. It never reached main (`origin/main` reflog: `d038e267`, `c40b8b10` (another session's; `5df21cbc` is not its ancestor), then `f20ac6f3`). The builder did say nothing was type-checked or rendered; the system worked because the lead's run type-checks.
2. Section 3, `home-1280`: "the Homework row 'What Khôi has due and has handed in'". The row is below the fold, and the child shown is Châu.
3. Section 1, Minor 1: "every `Bi`, `useCopy().beneath`, `BiText`, `LkText`, `readingLine` on a family's page shows the Vietnamese beneath". True for those; the strings on the same pages that do not go through them stay English (seen; new Minor 1).
4. Section 1, Journal: "Notes your child keeps". The Personal tab can only show notes the signed-in login owns (`personal_journal_view`: `owner_user_id = auth.uid()`), never a child's own notes made on the child's login, and it is not filtered by the child shown (Major 1).
5. Section 1, Resources: "'The teachers add things here when they share them.'" It is the empty state's TITLE with no body, so `EmptyState` adds its default English sentence under it (`EmptyState.tsx:15`, `:79`; seen).
6. Counted, not run: `family-child-switch.test.mjs` has 73 `check(` cases, `family-week-sentence.test.mjs` 13; the PREVIEW_SCREENS row and `run.mjs` line are in (`7fbfc57a`).

## 4. New findings (most severe first)

No Blocker.

**[Major] 1. "Khôi's journal" shows lists that are not Khôi's, says it holds "Notes your child keeps", and its one filled button writes as the parent with no child attached**
- Evidence, seen: `journal-current-one-390`: title "Khôi's journal / Nhật ký của Khôi" (y 76-128), "Notes your child keeps, and the journals written with the teacher and the class." (y 155-245), then "+ Personal / Cá nhân" (outline, y 272-320) and "Collaborate / Viết cùng" (filled, full width, y 333-380), then the tabs "Personal / About your child / Class Journals" and "No journal entries yet / Entries you write here are listed newest first." in English only (y 498-598). `journal-current-one-1280`: the same, the two buttons beside the description (x 704-1023 y 287-334).
- Code: the title and description are new in C10 (`StudentJournal.tsx:67-79`, `copy/family.ts` `childPage.journal.*`). The Personal and Class lists take no child (`StudentJournal.tsx:119-126`, `:138-145`: `<JournalList type="personal" />`, `<JournalList type="class" />`; only "About your child" passes `studentId`, `:128-135`). By RLS (`20251101045236_...sql:12-17`) a personal journal is visible to its owner only, so the Personal tab is the signed-in login's own notes; the Class tab is every class journal of every class whose child is linked to this login (`:34-48`, by `linked_user_id` only, so a family login that is a family's `primary_user_id` or a `secondary_user_id` (`is_family_student`, `20261113130000:85-96`) reads none there, and none under "About your child" either, whatever exists). The buttons open `JournalEditor` with a type and no student (`StudentJournal.tsx:51-62`; the editor sets `student_id` only when one is chosen, `JournalEditor.tsx:139-144`), owned by the parent. "Collaborate" makes a `collab_student_teacher` journal and invites the teacher chosen in the editor (`JournalEditor.tsx:158-164`, a `journal_members` row and the teacher's "Journal Collaboration Invitation"), and that type is listed in none of the page's three tabs (each `JournalList` filters `eq("type", ...)` on personal, student or class, `JournalList.tsx:72-74`), so the parent cannot find it again here.
- Why it matters to the parent: the page's title tells the parent this is their child's journal. A parent who taps the big "Collaborate" or "+ Personal" and writes "for Khôi" has written a note attached to no child, which then shows on "Châu's journal" too; with two children in two classes, each child's page lists both classes' journals; and an empty Personal tab reads as "Khôi keeps no notes" when the page could never show them. That is a label the data does not support (DESIGN_CONTRACT rule 4; brief, Truth), introduced by this round's renaming. Whether a parent may write here at all is the owner's open question (R13 section 7, C10-FAM section 5); until it is answered, the page should not present that write as its main action under the child's name.
- Fix (presentation only, no new read): for a family login (`family` from `useChildAudience`, already in the component) draw only the "About your child" tab, the one list filtered by the child; drop the Personal and Class tabs and the two write buttons for a family login until the owner decides; describe what is shown ("What the teachers wrote about {name}. / Những gì thầy cô viết về {name}."), and give that tab a bilingual empty state in the parent's words ("Nothing written about {name} yet. / Chưa có ghi chép nào về {name}.") instead of `JournalList`'s English default (a `forParent` / `emptyTitle` / `emptyBody` prop on `JournalList`, family words in `copy/family.ts`). If the owner wants the class journals shown to parents, filtering them by the child's classes is a query change: the lead's, with its own test. Add `c7fam-journal&current=two` to the shot list so the frame proves the two children's pages differ. Files: `StudentJournal.tsx` (shared with STU: coordinate), `JournalList.tsx` (journal package), `copy/family.ts`.

**[Minor] 1. English-only and child-voiced lines left on the More pages with a child shown**
- Evidence, seen: Journal's empty state (above, `JournalList.tsx:197-198`) and its search labels ("Search entries by title", "Title", `:185-189`), English. Videos: the grade labels "Great job / Good try / Keep trying" (`videos-current-one-390` y 520-620; `VideoProgressCard.tsx:29-36`, `:103`), the dates "Thu 3 Dec / Fri 20 Nov / Fri 6 Nov" without their Vietnamese (`:102`, `shortDate`), "came up 2×" (y 706; `:119`), all English for the parent. Resources' last line, "When there is something to show, it will appear here." (y 600-614), and its search field's label and placeholder "Search resources" (y 237-305; `StudentResources.tsx:149-150`, `t.en` only), English; its failure for a family passes no bilingual `retryLabel` (`:184-189`), unlike Homework's (`HomeworkView.tsx` errorBlock). Code only (not in a frame): the class wall's "No videos shared yet." (`ClassVideoWall.tsx:113`), the wall's `aria-label` "`{class}` videos" (`:95`), "Play `{name}`'s video" (`:122`); Journal's tablist label "Which journals" (`StudentJournal.tsx:110`); `JournalList`'s "Error loading entries" toast (`:116`); the homework dialog behind "Open", which keeps the child's words ("Write my answer", `copy/student.ts:297` `hwd.write`, drawn by `HomeworkSubmission.tsx` inside the dialog).
- Why it matters: these are the lines a parent reads to learn how the child is doing ("Keep trying" on the last video, "came up 2×"), and they are the ones left in English on a portal that is bilingual everywhere else (contract rule 7). One page now mixes "3 video đã được thầy cô xem" with an English-only "Keep trying".
- Fix: in `VideoProgressCard` with `forParent`, the grade label through a family copy pair per grade ("Great job / Làm rất tốt", "Keep trying / Cố gắng thêm", drafts), the date as `dayEn` / `dayVi` (`familyDates.ts`, the form every other family date uses), "came up {n}×" as "{n} times / {n} lần"; Journal per Major 1; Resources per Minor 3; the wall's empty line and labels through `FamilyBi` / `biText` when `forParent`. Add a check in `family-child-switch.test.mjs` that renders the four pages for a family login and fails on a text node without `lang="vi"` beside it (the text-presence checks cannot see a missing pair).

**[Minor] 2. Emoji in the headings of the parent's Videos page, and the icon sits on the Vietnamese line**
- Evidence, seen: `videos-current-one-390` (and dark): "Speaking journey" (y 307) with the 🎥 at x 100-118 beside the Vietnamese "Hành trình nói" (y 332), not the title; 🧩 before "present simple" (y 706). Code: `VideoProgressCard.tsx:62`, `:81`, `:117`; `ClassVideoWall.tsx:98` (🌟 before the wall's title, below the fold). `Emoji` draws for every band but teen (`walls/Emoji.tsx:5-7`), and the family branch keeps it; the title is now two lines (`FamilyBi`, an inline block), so the inline emoji takes the last line's baseline. The child's own page draws it on its one line (`student-videos-390` y 235).
- Why it matters: DESIGN_SYSTEM s.16 (`docs/DESIGN_SYSTEM.md:567`) allows emoji "only inside the child's own content or a reward moment in the young scale" and lists "Emoji as icons in ... headings" as a don't; on a parent's page the icon also looks misplaced, beside the translation instead of the title.
- Fix: with `forParent`, no `Emoji` in these three places (or a lucide `Video` / `Puzzle` / `Sparkles` icon in a `flex items-start gap-2` row, `mt-1` on the icon so it sits on the first line). Files: `VideoProgressCard.tsx`, `ClassVideoWall.tsx` (STU-shared; coordinate).

**[Minor] 3. Resources with nothing shared says so three times, the last in English, under a search box that can find nothing**
- Evidence, seen: `resources-current-one-390`: "0 things to explore / 0 mục để khám phá" (y 160-195), a "Search resources" field (y 237-305), an `h3` of two sentences in the serif, "Nothing here yet. The teachers add things here when they share them." (y 485-532, its Vietnamese y 541-578), then "When there is something to show, it will appear here." (y 600-614). Code: `StudentResources.tsx:191-199` passes the family sentence as `title` with no `body`, and `EmptyState` fills the body with its default (`EmptyState.tsx:15`, `:79`); the count is the page's description regardless of zero.
- Why it matters: R13 asked for "the same fact" not to be said twice; here a parent reads it three times, once as a count of zero, and the serif title is a paragraph (DESIGN_CONTRACT: `EmptyState` is a title and one sentence).
- Fix: title "Nothing shared yet / Chưa có tài liệu nào" (`font-sans` Vietnamese), body "The teachers add things here when they share them. / Thầy cô sẽ thêm tài liệu vào đây khi chia sẻ." (both already in `copy/family.ts`, split in two keys); while `resources.length === 0`, no count line and no search or class filter. `StudentResources.tsx`, `copy/family.ts`.

**[Minor] 4. The week sentence breaks its date at 1280: "on Wed / 2 Dec."**
- Evidence, seen: `home-1280` and `home-theme-dark-1280`, the band's right column: "This week so far, Châu attended the lesson on Wed" (y 380) / "2 Dec." (y 405). Code: `dayEn` (`familyDates.ts:37-40`) returns `toLocaleDateString` with plain spaces, used by `weekSentence.ts:131`, `:137`, `:153`.
- Why it matters: the date is the fact of the home's lead sentence; the round fixed exactly this in Tuition's title and not here.
- Fix: in `familyDates.ts` return every short form with U+00A0 between its parts (`dayEn`, `dayVi`, `shortEn`, `longEn`), which keeps every family date whole at once; a case in `family-week-sentence.test.mjs` ("no breakable space inside a date"). Family file.

**[Minor] 5. The class reports row waits silently up to 1.5 s, and can still navigate after the parent has gone elsewhere**
- Evidence, code (motion and interaction judged from code, not seen): `ChildPortrait.tsx:550-566`. On a tap the row prevents the navigation, waits for `loadReportsCode()` or `REPORTS_WAIT_MS` (1500), then carries. No pressed, busy or pending state is drawn meanwhile. On a phone there is no hover, so the code is asked for on `pointerdown` (`:256`) a moment before the click: after each deploy (new chunk names; `public/service-worker.js` caches at run time only) the first tap waits for the download. The `setTimeout` is never cleared: if the parent, seeing nothing happen, taps the bar's Tuition, the pending `go` still calls `carryNavigate(reportsTo)` when the timer fires.
- Why it matters: MOTION_SYSTEM s.1 puts "confirm an interaction" first; a tap that does nothing visible for up to 1.5 s invites a second tap, and the second tap can be overridden.
- Fix: if the code is already loaded, carry at once; if not, navigate at once without the carry (the route's own lazy loading shows its fallback), or draw the row as busy (`aria-busy`, the chevron replaced by the `RotateCw` used elsewhere) while it waits. Either way keep the timer id and clear it on unmount and when the location changes, so a pending carry never fires after the parent has left. `ChildPortrait.tsx`.

**[Minor] 6. At 1280 the header's failure line splits "Try / again" and grows the header by 45 px**
- Evidence, seen: `homework-current-one-failnow-1280`: the button x 684-1003 y 12-100 reads "Children could not be loaded · Try / again", Vietnamese under it; the header's border at y 113 (measured; y 68 on `home-1280`). Code: `ProfileSwitcher.tsx:113-132`, one wrapping span for both phrases.
- Why it matters: the action word is split on the one control that fixes the page, and every page's content drops 45 px while the list is failing.
- Fix: put "Try again" in its own `whitespace-nowrap` span; at `lg` let the English run on one line (`lg:whitespace-nowrap`, with the Vietnamese under it) so the header stays two lines. Shell file (lead).

**[Minor] 7. Smaller points**
- Tuition's sibling row wraps with a third (departed) child and only the last row sits on the rule (`tuition-link-left-nobill-390` y 160-270; `SiblingLinks.tsx:53`, inset shadow on the `ul`). Draw the rule per row (a bottom border on each `li` with negative margin, or `divide`-free row lines), or put a departed child after a small "Has left" label on its own line.
- `VideoProgressCard` draws nothing while loading and its failure has no Try again (`:56`, `:59-71`); both now face parents. A `SkeletonCard` and `ErrorState` with `onRetry` (contract rule 3).
- Journal's tab casing: "Class Journals" beside "About your child" (`lk.journal.class`). Sentence case.
- The Homework row sets the selection on any click, ctrl- and middle-click included (`ChildPortrait.tsx:541`); harmless, but `onClick` could skip modified clicks as the reports row does (`:551`).
- The new portrait checks match source text; a render case for `ChildPortrait` (jsdom, as R13 counted for the builder's own runs) would have caught `f20ac6f3` before the lead's type-check did.

**Decisions left to the owner (judged, not decided)**
- A next-lesson line on the home and portrait. My judgment: yes. It is the home's only missing answer to "what should I do" and its only path to 95; the read is one small query keyed by child (future `sessions` of the child's classes on the Hanoi date), kept outside `fetchChildren` as C10-FAM proposes, with four states ("Next lesson: Mon 7 Dec, 17:30", none booked, could not load, loading) and never a guess when the timetable read fails.
- A parent writing as or for the child. Three places do it today: Journal's Personal / Collaborate (Major 1), the hearts on classmates' videos, sent with the child's id (`ClassVideoWall.tsx:79-82`, `:135-144`, `toggle_video_heart` with `p_student`), and Homework's "Open", which opens the child's full answer box (`HomeworkView.tsx:320-335`, `HomeworkDetailDialog.tsx:492`, no family guard). One decision covers all three. My judgment: helping a young child hand in homework is plausible and worth allowing; a parent's heart or journal entry sent as the child is not, and nothing should be written under a child's name that the child did not write. Until it is decided, label "Open" honestly when the dialog lets the parent hand in ("Open / hand in for {name}"), and do not offer the journal writes (Major 1).

## 5. What would raise each score to its bar

- **Navigation (90, now 86.4):** Major 1 (Functional 5: 89.4); Minors 1-3 and 6 (Visual 5: 93.4); a gutter for the assistant below `sm` (Responsive 5: 95.0). Hierarchy 5 needs Major 1 and Minor 1 together.
- **Home (95, now 94.0):** the next-lesson line (Hierarchy 5: 97.0).
- **Portrait (95, now 89.0):** Minor 4 (Visual 5: 93.0), Minor 5 (Animation 5: 96.0), the next-lesson line (Hierarchy 5: 99.0); the eyebrow slot and month list for Consistency 5.
- **Tuition (90, now 92.0, PASS):** keep it. Further: the sibling row's rule and a frame of the date column (Visual 5), the assistant's gutter (Responsive 5), the child's name in the tab title (Accessibility 5).
- **Reports (90, now 92.4, PASS):** keep it. R11 Minor 1 decided and done (Functional 5: 95.4).

## 6. What is genuinely good and must not be lost

- One line makes every bilingual string on a child's page bilingual for a family login (`useAgeBand.tsx:175`), and the child's own login is untouched (`student-homework-390`, `student-videos-390`: "My homework", "Waiting for you", "Start", "My speaking journey", "Your latest videos ...").
- The family titles name the child from the list the rule trusts, and fall back to the menu's name, never a guess.
- The picker now asks the question with nothing pre-chosen, and its way out is plainly a button.
- The preview fixtures check themselves: a frame that would only look right now fails loudly (red band) when the page does the wrong thing.
- Tuition's month titles stay whole in both languages through one helper and the copy, not a one-off fix.
- The home has a real test of what it says about a child's week, run on the module itself.

## 7. Could not judge

- Everything under "Not seen" at the top, in particular the Homework row and the reports row on the home, the homework dialog a parent opens, Journal with entries, the Videos wall, any pending state, the picker and the failure in dark.
- What a real family login sees in the journal: which accounts are `linked_user_id`, `secondary_user_id` or `families.primary_user_id` in production decides whether the Class and About tabs show anything; the code shows they are never filtered by the child shown.
- How long the reports chunk takes on a parent's phone after a deploy (Minor 5's wait): not measurable here.
- Vietnamese quality of the 34 new drafts (`childPage.*`, `links.homeworkNoteNamed`).
- The deployed site (`c59d6481`) was not opened. Motion: from code only.
